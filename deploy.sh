#!/bin/bash
set -e
echo "=== Deploying AgentForge to VPS ==="
VPS="root@46.224.230.194"
SSH="ssh -i ~/.ssh/id_ed25519 -o StrictHostKeyChecking=no"
APP_DIR="/opt/agentforge"

# Create dir on VPS
$SSH $VPS "mkdir -p $APP_DIR"

# Sync files (exclude node_modules, .git)
rsync -avz --delete \
  --exclude node_modules \
  --exclude .git \
  --exclude dist \
  -e "ssh -i ~/.ssh/id_ed25519 -o StrictHostKeyChecking=no" \
  ./ $VPS:$APP_DIR/

# Build and start on VPS
$SSH $VPS "cd $APP_DIR && docker compose up -d --build"

echo "=== Deploy complete ==="
echo "Server: http://46.224.230.194:3100"
