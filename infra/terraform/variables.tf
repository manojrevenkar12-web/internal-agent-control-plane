variable "region" {
  type    = string
  default = "eu-north-1"
}

variable "environment" {
  type    = string
  default = "prod"
}

variable "owner_team" {
  type    = string
  default = "ai-enablement"
}

variable "bundle_dir" {
  description = "Directory with dist/, node_modules/ and run.sh, built by CI."
  type        = string
  default     = "../../dist"
}

variable "claude_model" {
  type    = string
  default = "claude-sonnet-4-5"
}

variable "max_concurrency" {
  description = "Caps parallel invocations, and with them parallel model calls."
  type        = number
  default     = 20
}

variable "log_retention_days" {
  type    = number
  default = 30
}
