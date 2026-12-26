# memoria

## Memoria Universe (main gateway)

Static site, no build step. Run it locally:

```bash
python3 -m http.server 8080
# then open http://localhost:8080
```

Structure:

- `index.html`: the universe (galaxy, four planets, hero copy).
- `js/universe.js`: starfield, galaxy, planet rendering, hover, zoom transition.
- `js/config.js`: contact link, soundtrack path (empty until a licensed track exists).
- `css/styles.css`: design tokens and layout.
- `demo/{couples,friends,family,pets}/`: world pages. Currently placeholders; the demos are the next build step.
