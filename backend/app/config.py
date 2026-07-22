"""Configurazione dell'applicazione: legge le variabili da env/.env."""
import os

from dotenv import load_dotenv

# Carica le variabili dal file .env se presente
load_dotenv()

# Cartella `backend/` (usata per il DB SQLite di default)
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# URL del DB.
# Default ZERO-CONFIG: file SQLite dentro backend/ → si clona e si avvia senza
# installare né configurare nulla. Per usare PostgreSQL basta valorizzare
# DATABASE_URL nel file .env (vedi .env.example), es.:
#   DATABASE_URL=postgresql+psycopg://utente:password@localhost:5432/workflow
# NB: nessuna credenziale va scritta qui: i segreti stanno in .env (gitignorato).
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    f"sqlite:///{os.path.join(BASE_DIR, 'workflow.db')}",
)

# Porta dell'API
API_PORT = int(os.getenv("API_PORT", "8080"))

# Utente corrente fittizio (usato per MyTaskList ecc.)
CURRENT_USER = os.getenv("CURRENT_USER", "m.rossi")
