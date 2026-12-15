# Routing and runtime

App.tsx uses BrowserRouter. WebsiteLayout serves the product story at / and its platform, technology, simulation, solutions, about and docs anchors. Public pages make no acquisition requests. The docs anchor links to the full Studio reference. Web hosts must rewrite direct application URLs to index.html.

StudioLayout in layouts/AppLayout.tsx owns connectivity, asset selection, the palette and error boundaries. Existing workspaces are lazy loaded below /studio. Legacy operational paths redirect with query and hash preserved. The public /simulation and /docs paths now introduce the corresponding Studio workspaces.

Vite proxies /api and /ws to FastAPI on port 8000. Production deployments should configure the API and socket origins in frontend/src/api/client.ts through the Vite environment. The website and Simulation Lab share the lazy Motor component.
