import os
import sys
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

# Configure isolated test environment BEFORE any app.database.session import
_TEST_TMP_DIR = Path(tempfile.mkdtemp(prefix="vertex_pytest_"))
_TEST_DB = _TEST_TMP_DIR / "test_vertex.db"
# Bootstrap training writes artifacts and manifests. Keep tests out of the operator registry.
(ROOT_DIR / "logs").mkdir(exist_ok=True)
_output_dir = tempfile.TemporaryDirectory(prefix="pytest_", dir=ROOT_DIR / "logs")
_TEST_OUTPUT = Path(_output_dir.name)
os.environ["VERTEX_MODELS_DIR"] = str(_TEST_OUTPUT / "models")
os.environ["VERTEX_DATASETS_DIR"] = str(_TEST_OUTPUT / "datasets")
os.environ["VERTEX_ENV"] = "test"
os.environ["VERTEX_DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"
os.environ["VERTEX_SMTP_ENABLED"] = "true"
os.environ["VERTEX_SMTP_USE_MOCK"] = "true"
os.environ["VERTEX_OLLAMA_ENABLED"] = "false"


@pytest.fixture(scope="session")
def client():
    from app.core.config import get_settings
    from app.database.session import Base, engine
    from app.main import app
    from training.train_models import run_bootstrap_training

    get_settings.cache_clear()
    Base.metadata.create_all(bind=engine)
    run_bootstrap_training()

    with TestClient(app) as tc:
        yield tc
