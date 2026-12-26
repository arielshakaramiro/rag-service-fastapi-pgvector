"""Create tables and load the bundled documents:  python scripts/seed.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import main  # noqa: E402

s = main.get_settings()
if not s.database_url or not s.gemini_key:
    sys.exit("Set DATABASE_URL and GEMINI_API_KEY first.")
print(main.seed(s, main.get_store(s)))
