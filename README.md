# Secure Notes frontend

Static HTML/CSS/JavaScript client for the Secure Notes API.

## Render deployment

1. Push the contents of this folder to a GitHub repository.
2. In Render, create a Blueprint from that repository, or create a Static Site with publish directory `.` and no build command.
3. Edit `config.js`: set `window.API_BASE_URL` to the backend service URL (for example `https://secure-notes-api.onrender.com`) without a trailing slash. Commit and push this change.
4. Set the backend `FRONTEND_ORIGIN` environment variable to this site's exact Render URL and redeploy the backend.

For local use, the config defaults to `http://localhost:3000`.
