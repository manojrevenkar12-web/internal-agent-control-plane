output "slack_events_url" {
  value = "${aws_apigatewayv2_api.http.api_endpoint}/slack/events"
}

output "function_name" {
  value = aws_lambda_function.service.function_name
}
