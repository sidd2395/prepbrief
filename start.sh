#!/bin/bash

set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

echo ""
echo "  PrepBrief"
echo "  ==========="
echo ""

# Resolve Python 3.9+
PYTHON3=""
for candidate in python3.13 python3.12 python3.11 python3.10 python3.9 python3 /opt/homebrew/bin/python3 /usr/local/bin/python3; do
  if command -v "$candidate" >/dev/null 2>&1; then
    version=$("$candidate" -c "import sys; print(sys.version_info.major * 100 + sys.version_info.minor)" 2>/dev/null || echo 0)
    if [ "$version" -ge 309 ] 2>/dev/null; then
      PYTHON3="$candidate"
      break
    fi
  fi
done

if [ -z "$PYTHON3" ]; then
  echo "  Python 3.9+ is required but was not found."
  echo "  Install with Homebrew: brew install python@3.12"
  echo ""
  exit 1
fi

# Resolve Node
NODE=""
for candidate in node /opt/homebrew/bin/node /usr/local/bin/node; do
  if command -v "$candidate" >/dev/null 2>&1; then
    NODE="$candidate"
    break
  fi
done

if [ -z "$NODE" ]; then
  echo "  Node.js is required. Install with: brew install node"
  echo ""
  exit 1
fi

NPM="$(dirname "$NODE")/npm"
if [ ! -x "$NPM" ]; then
  echo "  npm not found alongside node. Please reinstall Node.js."
  exit 1
fi

# Check .env
if [ ! -f "$BACKEND_DIR/.env" ]; then
  echo "  No backend/.env found. Create it first:"
  echo "    cp backend/.env.example backend/.env"
  echo "    # then set ANTHROPIC_API_KEY inside"
  echo ""
  exit 1
fi

if grep -q "your_api_key_here" "$BACKEND_DIR/.env" 2>/dev/null; then
  echo "  ANTHROPIC_API_KEY is not set in backend/.env."
  echo "  Edit the file and replace 'your_api_key_here' with your key."
  echo ""
  exit 1
fi

# Set up Python venv
if [ ! -d "$BACKEND_DIR/venv" ]; then
  echo "  Creating Python virtual environment..."
  "$PYTHON3" -m venv "$BACKEND_DIR/venv"
  echo "  Installing backend dependencies..."
  "$BACKEND_DIR/venv/bin/pip" install --quiet --upgrade pip
  "$BACKEND_DIR/venv/bin/pip" install --quiet -r "$BACKEND_DIR/requirements.txt"
  echo "  Backend ready."
fi

# Install frontend deps
if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
  echo "  Installing frontend dependencies..."
  (cd "$FRONTEND_DIR" && "$NPM" install --silent)
  echo "  Frontend ready."
fi

echo "  Starting servers..."
echo ""

# Use explicit variables so paths with spaces are handled correctly
UVICORN="$BACKEND_DIR/venv/bin/uvicorn"

(cd "$BACKEND_DIR" && "$UVICORN" main:app --reload --port 8000 --log-level warning) &
BACKEND_PID=$!

sleep 1

(cd "$FRONTEND_DIR" && "$NPM" run dev) &
FRONTEND_PID=$!

echo "  Frontend : http://localhost:3000"
echo "  Backend  : http://localhost:8000"
echo "  API docs : http://localhost:8000/docs"
echo ""
echo "  Press Ctrl+C to stop."
echo ""

cleanup() {
  echo ""
  echo "  Stopping servers..."
  kill "$BACKEND_PID" 2>/dev/null || true
  kill "$FRONTEND_PID" 2>/dev/null || true
  exit 0
}

trap cleanup INT TERM

wait
