from fastapi import APIRouter

from roomflow.core.config import settings


router = APIRouter(tags=["Состояние"])


@router.get("/health")
async def health_check():
    return {"status": "ok", "app": settings.app_name}
