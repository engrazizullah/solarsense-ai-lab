"""Serving without scikit-learn: same answers, less memory (512 MB host)."""

import subprocess
import sys

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression

from app.ml.forecast import FEATURES, LinearModel


def test_numpy_linear_model_matches_scikit_learn():
    rng = np.random.default_rng(0)
    X = pd.DataFrame(rng.normal(size=(300, len(FEATURES))), columns=FEATURES)
    y = X.to_numpy() @ rng.normal(size=len(FEATURES)) + 2.0
    fitted = LinearRegression().fit(X, y)
    served = LinearModel.from_fitted(fitted, FEATURES)
    assert np.allclose(served.predict(X), fitted.predict(X))


def test_api_does_not_import_scikit_learn():
    # A fresh interpreter: importing the whole app must not pull in sklearn (~80 MB).
    code = "import sys, app.main; sys.exit(1 if 'sklearn' in sys.modules else 0)"
    env = {"DATABASE_URL": "postgresql+psycopg://u:p@localhost/db", "PATH": ""}
    result = subprocess.run([sys.executable, "-c", code], env=env, capture_output=True)
    assert result.returncode == 0, result.stderr.decode()[-500:]
