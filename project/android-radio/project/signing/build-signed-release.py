"""Standardaufruf der gemeinsamen passwortgeschützten Release-Implementierung."""
from pathlib import Path
import runpy
import sys

sys.dont_write_bytecode = True
runpy.run_path(str(Path(__file__).with_name('build-from-backup.py')))['cli']()
