import subprocess,threading,sys
sys.path.insert(0,'.')
from app import app
from werkzeug.serving import make_server
server=make_server("127.0.0.1",5000,app)
threading.Thread(target=server.serve_forever,daemon=True).start()
sys.exit(subprocess.call(['node','tests/browser.cjs']))
