#!/usr/bin/env python3
"""
Vertex - Advanced AI Tool Condition Monitor
Automated system runner with modern dark UI
"""

import subprocess
import sys
import os

def main():
    """Run Vertex system"""
    print("🔶 VERTEX - Advanced AI Tool Condition Monitor")
    print("=" * 50)

    # Install requirements
    print("📦 Installing requirements...")
    try:
        subprocess.check_call([sys.executable, "-m", "pip", "install", "-r", "vertex_requirements.txt"])
        print("✅ Requirements installed")
    except:
        print("⚠️ Using existing packages")

    # Run Vertex
    print("🚀 Starting VERTEX...")
    print("🌐 Opening at http://localhost:8501")
    print("🛑 Press Ctrl+C to stop")

    subprocess.run([sys.executable, "-m", "streamlit", "run", "vertex_app.py"])

if __name__ == "__main__":
    main()
