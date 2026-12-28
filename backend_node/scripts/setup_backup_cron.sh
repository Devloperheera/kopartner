#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# Setup cron job for KoPartner database backups
# Run this once on the server to register the daily backup cron.
#
# Usage:
#   ./setup_backup_cron.sh                    # daily at 2:00 AM (default)
#   ./setup_backup_cron.sh "0 3 * * *"        # daily at 3:00 AM
#   ./setup_backup_cron.sh "0 */6 * * *"      # every 6 hours
# ─────────────────────────────────────────────────────────────────────────────

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(dirname "$SCRIPT_DIR")"
BACKUP_SCRIPT="$SCRIPT_DIR/db_backup.js"
LOG_FILE="/var/log/kopartner_db_backup.log"
CRON_SCHEDULE="${1:-0 2 * * *}"

# Resolve node binary (works whether using system node, nvm, etc.)
NODE_BIN="$(which node)"

# Create log file with proper permissions
sudo touch "$LOG_FILE" 2>/dev/null || touch "$LOG_FILE"
sudo chown "$(whoami)" "$LOG_FILE" 2>/dev/null || true

CRON_ENTRY="$CRON_SCHEDULE cd $BACKEND_DIR && $NODE_BIN $BACKUP_SCRIPT >> $LOG_FILE 2>&1"
CRON_COMMENT="# KoPartner DB backup"

# Remove any existing entry, then add fresh one
(crontab -l 2>/dev/null | grep -v "db_backup.js" | grep -v "KoPartner DB backup") | crontab - || true
(crontab -l 2>/dev/null; echo ""; echo "$CRON_COMMENT"; echo "$CRON_ENTRY") | crontab -

echo ""
echo "✓ Cron job installed!"
echo "  Schedule : $CRON_SCHEDULE"
echo "  Script   : $BACKUP_SCRIPT"
echo "  Log      : $LOG_FILE"
echo ""
echo "Current crontab:"
crontab -l
