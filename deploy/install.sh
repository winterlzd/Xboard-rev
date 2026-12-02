#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/winterlzd/Xboard-rev.git}"
INSTALL_DIR="${INSTALL_DIR:-/opt/xboard-rev}"
DOMAIN="${DOMAIN:-}"

SUDO=""
if [ "$(id -u)" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
  else
    echo "Error: please run as root or install sudo." >&2
    exit 1
  fi
fi

# 1. Install Docker & Docker Compose plugin if missing
if ! command -v docker >/dev/null 2>&1; then
  echo "[1/6] Installing Docker..."
  curl -fsSL https://get.docker.com | $SUDO sh
  $SUDO systemctl enable --now docker >/dev/null 2>&1 || true
fi

if ! $SUDO docker compose version >/dev/null 2>&1; then
  echo "Error: 'docker compose' plugin is required. Please install docker-compose-plugin." >&2
  exit 1
fi

# 2. Prepare project directory (use current directory if compose.yaml exists)
if [ -f "./compose.yaml" ] && [ -f "./.env.example" ]; then
  WORKDIR="$(pwd)"
  echo "[2/6] Using existing workspace: ${WORKDIR}"
else
  echo "[2/6] Cloning repository into ${INSTALL_DIR}..."
  if ! command -v git >/dev/null 2>&1; then
    echo "Error: git is required when running outside the repository." >&2
    exit 1
  fi
  if [ ! -d "${INSTALL_DIR}/.git" ]; then
    $SUDO mkdir -p "$(dirname "${INSTALL_DIR}")"
    $SUDO git clone "${REPO_URL}" "${INSTALL_DIR}"
  fi
  WORKDIR="${INSTALL_DIR}"
fi
cd "${WORKDIR}"

# 3. Create required bind-mount directories
echo "[3/6] Creating runtime directories..."
mkdir -p .docker/.data storage/logs storage/theme plugins

# 4. Initialize .env and generate APP_KEY if empty
echo "[4/6] Checking .env configuration..."
if [ ! -f ".env" ]; then
  cp .env.example .env
fi

if grep -q '^APP_KEY=$' .env; then
  if command -v openssl >/dev/null 2>&1; then
    APP_KEY_VAL="$(openssl rand -base64 32)"
    sed -i.bak "s|^APP_KEY=$|APP_KEY=base64:${APP_KEY_VAL}|" .env && rm -f .env.bak
    echo "Generated fresh APP_KEY in .env."
  else
    echo "Warning: openssl not found; please set APP_KEY in .env manually."
  fi
fi

# 5. Pull image, run initial installer if needed, and start services
echo "[5/6] Pulling image and starting Xboard-rev..."
$SUDO docker compose pull
if grep -q '^INSTALLED=false' .env; then
  if [ -t 0 ]; then
    $SUDO docker compose run -it --rm xboard php artisan xboard:install
  elif [ -r /dev/tty ]; then
    $SUDO docker compose run -it --rm xboard php artisan xboard:install </dev/tty
  else
    $SUDO docker compose run --rm xboard php artisan xboard:install
  fi
fi
$SUDO docker compose up -d

# 6. Optional Nginx template setup when DOMAIN is provided
echo "[6/6] Finalizing reverse proxy..."
if [ -n "${DOMAIN}" ] && [ -d "/etc/nginx" ]; then
  $SUDO cp deploy/nginx/conf.d/xboard-security.conf /etc/nginx/conf.d/xboard-security.conf
  $SUDO sed -i.bak "s|xboard.example.com|${DOMAIN}|g" /etc/nginx/conf.d/xboard-security.conf && $SUDO rm -f /etc/nginx/conf.d/xboard-security.conf.bak

  $SUDO mkdir -p /etc/nginx/sites-available /etc/nginx/sites-enabled
  $SUDO sed "s|xboard.example.com|${DOMAIN}|g" deploy/nginx/sites-available/xboard.example.com.conf | $SUDO tee "/etc/nginx/sites-available/${DOMAIN}.conf" >/dev/null
  $SUDO ln -sf "/etc/nginx/sites-available/${DOMAIN}.conf" "/etc/nginx/sites-enabled/${DOMAIN}.conf"
  echo "Nginx templates installed for ${DOMAIN}. Issue TLS certificates (e.g. certbot) before running 'nginx -t && systemctl reload nginx'."
fi

echo "Done! Xboard-rev is listening on 127.0.0.1:7001."
