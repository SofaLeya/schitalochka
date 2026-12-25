#!/usr/bin/env python3
"""Threaded static server for Playwright: parallel asset loads, same files as http.server."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ThreadingHTTPServer(('0.0.0.0', 8765), SimpleHTTPRequestHandler).serve_forever()
