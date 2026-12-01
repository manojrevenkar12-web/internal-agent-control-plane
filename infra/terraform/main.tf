terraform {
  required_version = ">= 1.6"
  required_providers {
    aws     = { source = "hashicorp/aws", version = "~> 5.60" }
    archive = { source = "hashicorp/archive", version = "~> 2.4" }
  }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = { service = "internal-agent-control-plane", owner = var.owner_team, data_class = "confidential" }
  }
}

locals {
  name = "internal-agent-control-plane-${var.environment}"
}

# Secrets live in Secrets Manager; the function reads them at start. Values are set outside Terraform.
resource "aws_secretsmanager_secret" "anthropic" {
  name = "${local.name}/anthropic-api-key"
}

resource "aws_secretsmanager_secret" "slack" {
  name = "${local.name}/slack"
}

data "archive_file" "bundle" {
  type        = "zip"
  source_dir  = var.bundle_dir
  output_path = "${path.module}/.build/bundle.zip"
}

data "aws_iam_policy_document" "assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "fn" {
  name               = local.name
  assume_role_policy = data.aws_iam_policy_document.assume.json
}

# Least privilege: write its own logs, read its own two secrets. Nothing else.
data "aws_iam_policy_document" "fn" {
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.fn.arn}:*"]
  }
  statement {
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [aws_secretsmanager_secret.anthropic.arn, aws_secretsmanager_secret.slack.arn]
  }
}

resource "aws_iam_role_policy" "fn" {
  role   = aws_iam_role.fn.id
  policy = data.aws_iam_policy_document.fn.json
}

resource "aws_cloudwatch_log_group" "fn" {
  name              = "/aws/lambda/${local.name}"
  retention_in_days = var.log_retention_days
}

# The Node HTTP server runs unchanged behind the AWS Lambda Web Adapter.
resource "aws_lambda_function" "service" {
  function_name    = local.name
  role             = aws_iam_role.fn.arn
  runtime          = "nodejs20.x"
  handler          = "run.sh"
  filename         = data.archive_file.bundle.output_path
  source_code_hash = data.archive_file.bundle.output_base64sha256
  memory_size      = 1024
  timeout          = 29
  architectures    = ["x86_64"]
  layers           = ["arn:aws:lambda:${var.region}:753240598075:layer:LambdaAdapterLayerX86:24"]

  reserved_concurrent_executions = var.max_concurrency

  environment {
    variables = {
      AWS_LAMBDA_EXEC_WRAPPER = "/opt/bootstrap"
      PORT                    = "8080"
      ANTHROPIC_SECRET_ARN    = aws_secretsmanager_secret.anthropic.arn
      SLACK_SECRET_ARN        = aws_secretsmanager_secret.slack.arn
      CLAUDE_MODEL            = var.claude_model
    }
  }
  depends_on = [aws_cloudwatch_log_group.fn]
}

resource "aws_apigatewayv2_api" "http" {
  name          = local.name
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_integration" "fn" {
  api_id                 = aws_apigatewayv2_api.http.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.service.invoke_arn
  payload_format_version = "2.0"
}

# Only Slack events are public; /ask, /proposals and /apps sit behind the company's identity-aware proxy.
resource "aws_apigatewayv2_route" "slack" {
  api_id    = aws_apigatewayv2_api.http.id
  route_key = "POST /slack/events"
  target    = "integrations/${aws_apigatewayv2_integration.fn.id}"
}

resource "aws_apigatewayv2_route" "internal" {
  for_each           = toset(["POST /ask", "GET /proposals", "POST /proposals/{id}", "POST /apps/assess"])
  api_id             = aws_apigatewayv2_api.http.id
  route_key          = each.value
  target             = "integrations/${aws_apigatewayv2_integration.fn.id}"
  authorization_type = "AWS_IAM"
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.http.id
  name        = "$default"
  auto_deploy = true
  default_route_settings {
    throttling_burst_limit = 50
    throttling_rate_limit  = 20
  }
}

resource "aws_lambda_permission" "api" {
  statement_id  = "AllowApiGateway"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.service.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.http.execution_arn}/*/*"
}
