from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    # App
    APP_NAME: str = "KoPartner API"
    APP_VERSION: str = "2.0.0"
    DEBUG: bool = False

    # Database
    DATABASE_URL: str = "mysql+aiomysql://root:password@localhost:3306/kopartner_db"

    # JWT
    JWT_SECRET: str = "change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15           # 15 minutes
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30             # 30 days

    # CORS
    CORS_ORIGINS: str = "*"

    # Admin
    ADMIN_USERNAME: str = "admin"
    ADMIN_PASSWORD: str = "admin"
    ADMIN_EMAIL: str = "admin@kopartner.in"
    ADMIN_2FA_ENABLED: bool = False

    # Fast2SMS
    FAST2SMS_API_KEY: str = ""
    FAST2SMS_SENDER_ID: str = "SIBPLR"
    DLT_OTP_TEMPLATE_ID: str = ""
    DLT_BOOKING_TEMPLATE_ID: str = ""
    DLT_PAYMENT_REMINDER_TEMPLATE_ID: str = ""

    # Email (Gmail SMTP / custom domain via Google Workspace)
    GMAIL_EMAIL: str = ""
    GMAIL_APP_PASSWORD: str = ""
    EMAIL_FROM_NAME: str = "KoPartner"   # Display name shown in recipient's inbox

    # Email (AWS SES)
    SES_ACCESS_KEY: str = ""
    SES_SECRET_KEY: str = ""
    SES_REGION: str = "ap-south-1"
    SES_FROM_EMAIL: str = ""

    # Cashfree
    CASHFREE_APP_ID: str = ""
    CASHFREE_SECRET_KEY: str = ""
    CASHFREE_ENVIRONMENT: str = "SANDBOX"

    # Razorpay
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""
    RAZORPAY_PAYMENT_LINK: str = ""

    # AWS S3
    S3_BUCKET_NAME: str = ""
    S3_ACCESS_KEY: str = ""
    S3_SECRET_KEY: str = ""
    S3_ENDPOINT_URL: str = ""
    S3_PUBLIC_BASE_URL: str = ""
    S3_REGION: str = "ap-south-1"

    # URLs
    FRONTEND_URL: str = "http://localhost:9000"
    BACKEND_URL: str = "http://localhost:9001"

    # Scheduler
    ENABLE_SCHEDULER: bool = False
    REDIS_URL: str = "redis://localhost:6379/0"

    # Sentry
    SENTRY_DSN: str = ""
    SENTRY_ENVIRONMENT: str = "production"

    # Agora
    AGORA_APP_ID: str = ""
    AGORA_APP_CERTIFICATE: str = ""

    @property
    def cors_origins_list(self) -> List[str]:
        if self.CORS_ORIGINS == "*":
            return ["*"]
        return [o.strip() for o in self.CORS_ORIGINS.split(",")]

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()
