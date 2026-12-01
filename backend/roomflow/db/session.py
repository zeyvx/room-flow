from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from roomflow.core.config import settings


engine = create_async_engine(settings.database_url, echo=settings.debug, pool_pre_ping=True)
session_maker = async_sessionmaker(bind=engine, expire_on_commit=False)
