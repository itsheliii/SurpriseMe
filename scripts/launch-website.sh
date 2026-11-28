#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
launch_dir=$(mktemp -d)
trap 'rm -f -- "$launch_dir/outputs.json"; rmdir -- "$launch_dir"' EXIT
outputs="$launch_dir/outputs.json"

npm run cdk -- deploy --all -c website=true --outputs-file "$outputs"

stack_output() {
  node -p 'require(process.argv[1])[process.argv[2]][process.argv[3]]' "$outputs" "$1" "$2"
}

export VITE_COGNITO_AUTHORITY="$(stack_output SurpriseMeAuth CognitoAuthority)"
export VITE_COGNITO_CLIENT_ID="$(stack_output SurpriseMeAuth CognitoClientId)"
export VITE_COGNITO_DOMAIN="$(stack_output SurpriseMeAuth CognitoDomain)"
npm run build --workspace frontend

bucket=$(stack_output SurpriseMeWebsite SiteBucket)
distribution=$(stack_output SurpriseMeWebsite DistributionId)
aws s3 sync frontend/dist "s3://$bucket"
invalidation=$(aws cloudfront create-invalidation --distribution-id "$distribution" \
  --paths '/*' --query 'Invalidation.Id' --output text)
aws cloudfront wait invalidation-completed --distribution-id "$distribution" \
  --id "$invalidation"

printf 'Website: %s\nAPI: %s\n' \
  "$(stack_output SurpriseMeWebsite SiteUrl)" "$(stack_output SurpriseMeApi ApiUrl)"
