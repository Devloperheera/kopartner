"""
Centralized structured logger for KoPartner backend.

Logs are written to:
  - Console (always, human-readable in debug, JSON in production)
  - logs/app.log (all INFO+ logs, rotated daily)
  - logs/error.log (ERROR+ logs with full tracebacks, rotated daily)

Usage:
    from app.core.logger import get_logger
    logger = get_logger(__name__)
    logger.info("user_registered", user_id="uuid", phone="+91987****210")
    logger.error("otp_send_failed", exc_info=True, identifier="+91987****210")
"""
import logging
import os
import sys
import traceback
from logging.handlers import TimedRotatingFileHandler
from typing import Any

import structlog


# Ensure logs directory exists
LOG_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "logs")
os.makedirs(LOG_DIR, exist_ok=True)

APP_LOG_FILE = os.path.join(LOG_DIR, "app.log")
ERROR_LOG_FILE = os.path.join(LOG_DIR, "error.log")


def _add_traceback(logger: Any, method: str, event_dict: dict) -> dict:
    """Attach traceback string to error logs when exc_info is present."""
    exc_info = event_dict.pop("exc_info", None)
    if exc_info:
        if exc_info is True:
            exc_info = sys.exc_info()
        if exc_info and exc_info[0] is not None:
            event_dict["traceback"] = "".join(traceback.format_exception(*exc_info))
    return event_dict


def configure_logging(debug: bool = False) -> None:
    log_level = logging.DEBUG if debug else logging.INFO

    # ── File handlers ─────────────────────────────────────────────────────────

    # App log — all INFO+ logs, rotated daily, keep 30 days
    app_handler = TimedRotatingFileHandler(
        APP_LOG_FILE, when="midnight", interval=1, backupCount=30, encoding="utf-8"
    )
    app_handler.setLevel(logging.INFO)
    app_handler.setFormatter(logging.Formatter(
        "%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    ))

    # Error log — ERROR+ logs with tracebacks, rotated daily, keep 90 days
    error_handler = TimedRotatingFileHandler(
        ERROR_LOG_FILE, when="midnight", interval=1, backupCount=90, encoding="utf-8"
    )
    error_handler.setLevel(logging.ERROR)
    error_handler.setFormatter(logging.Formatter(
        "%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    ))

    # Console handler
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setLevel(log_level)

    # ── Configure stdlib logging ──────────────────────────────────────────────

    root_logger = logging.getLogger()
    root_logger.setLevel(log_level)
    # Clear existing handlers to avoid duplicates on reload
    root_logger.handlers.clear()
    root_logger.addHandler(app_handler)
    root_logger.addHandler(error_handler)
    root_logger.addHandler(console_handler)

    # ── Configure structlog ───────────────────────────────────────────────────

    structlog.configure(
        processors=[
            structlog.contextvars.merge_contextvars,
            structlog.stdlib.add_log_level,
            structlog.processors.TimeStamper(fmt="iso"),
            _add_traceback,
            structlog.processors.StackInfoRenderer(),
            # In debug: pretty console output. In prod: JSON for file parsing.
            structlog.dev.ConsoleRenderer() if debug else structlog.processors.JSONRenderer(),
        ],
        wrapper_class=structlog.make_filtering_bound_logger(log_level),
        context_class=dict,
        logger_factory=structlog.stdlib.LoggerFactory(),
    )


def get_logger(name: str) -> structlog.BoundLogger:
    return structlog.get_logger(name)
