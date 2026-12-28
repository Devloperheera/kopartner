from logging.config import fileConfig
from sqlalchemy import engine_from_config, pool
from alembic import context

# Load app settings and models
from app.core.config import settings
from app.core.database import Base

# Import all models so Base.metadata is populated
from app.modules.auth.models import User, OTPRecord, RefreshToken, EmailVerificationToken  # noqa: F401
from app.modules.config.models import DocumentTypeConfig  # noqa: F401
from app.modules.user.models import Profile, KoPartnerProfile, ProfilePhotoHistory, UserDocument  # noqa: F401
from app.modules.notification.models import Notification, NotificationLog  # noqa: F401
from app.modules.services.models import ServiceCatalog, Booking  # noqa: F401
from app.modules.payment.models import MembershipPlan, Membership, Transaction  # noqa: F401
from app.modules.scheduler.models import SchedulerLog  # noqa: F401

config = context.config

# Build a sync URL for Alembic (swap async drivers to sync equivalents)
def get_sync_url() -> str:
    url = settings.DATABASE_URL
    url = url.replace("sqlite+aiosqlite", "sqlite")
    url = url.replace("mysql+aiomysql", "mysql+pymysql")
    return url

config.set_main_option("sqlalchemy.url", get_sync_url())

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
