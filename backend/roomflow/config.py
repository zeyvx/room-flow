import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")
BOT_TOKEN = os.getenv("BOT_TOKEN", "")
ADMIN_ID = int(os.getenv("ADMIN_ID", "0") or 0)
WEB_APP_URL = os.getenv("WEB_APP_URL", "http://localhost:8000")
DEBUG = os.getenv("DEBUG", "true").lower() == "true"
DB_PATH = ROOT / "data" / "roomflow.db"
