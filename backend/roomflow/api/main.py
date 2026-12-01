from fastapi import FastAPI

from roomflow.api.routes.health import router as health_router
from roomflow.core.config import settings


app = FastAPI(title=settings.app_name, version="0.1.0", debug=settings.debug)
app.include_router(health_router, prefix="/api")
