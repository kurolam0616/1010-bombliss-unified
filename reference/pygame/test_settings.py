"""settings.py tests — load/save/best scores."""
import json
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import settings
from constants import Difficulty


def test_load_missing_returns_defaults(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "SETTINGS_PATH", str(tmp_path / "nope.json"))
    s = settings.load_settings()
    assert s["muted"] is False
    assert s["best_scores"] == {d: 0 for d in Difficulty.ALL}


def test_save_and_load_roundtrip(tmp_path, monkeypatch):
    p = tmp_path / "settings.json"
    monkeypatch.setattr(settings, "SETTINGS_PATH", str(p))
    s = settings.load_settings()
    s["best_scores"][Difficulty.EASY] = 1234
    s["muted"] = True
    settings.save_settings(s)
    s2 = settings.load_settings()
    assert s2["best_scores"][Difficulty.EASY] == 1234
    assert s2["muted"] is True


def test_load_corrupt_json_returns_defaults(tmp_path, monkeypatch):
    p = tmp_path / "settings.json"
    p.write_text("{not valid json")
    monkeypatch.setattr(settings, "SETTINGS_PATH", str(p))
    s = settings.load_settings()
    assert s["best_scores"][Difficulty.NORMAL] == 0


def test_load_non_numeric_best_score_keeps_zero(tmp_path, monkeypatch):
    """Fix 8: corrupt best score value 唔可以 crash startup"""
    p = tmp_path / "settings.json"
    p.write_text(json.dumps({"best_scores": {"easy": "abc", "hard": None, "normal": 42}}))
    monkeypatch.setattr(settings, "SETTINGS_PATH", str(p))
    s = settings.load_settings()
    assert s["best_scores"]["easy"] == 0     # corrupt → 0
    assert s["best_scores"]["hard"] == 0     # None → 0
    assert s["best_scores"]["normal"] == 42  # valid 保留


def test_record_best_only_new():
    s = {"best_scores": {d: 0 for d in Difficulty.ALL}, "muted": False}
    assert settings.record_best(s, Difficulty.HARD, 500) is True
    assert settings.record_best(s, Difficulty.HARD, 300) is False  # lower
    assert settings.record_best(s, Difficulty.HARD, 500) is False  # equal
    assert s["best_scores"][Difficulty.HARD] == 500


def test_load_ignores_unknown_keys(tmp_path, monkeypatch):
    p = tmp_path / "settings.json"
    p.write_text(json.dumps({"best_scores": {"easy": 99, "hacker": 999}, "muted": True, "extra": 1}))
    monkeypatch.setattr(settings, "SETTINGS_PATH", str(p))
    s = settings.load_settings()
    assert s["best_scores"]["easy"] == 99
    assert "hacker" not in s["best_scores"]
    assert s["muted"] is True
