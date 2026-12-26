# Vetus Rex, la web

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # pruebas de compuerta
npm run build          # dist/
```

## La interfaz es la del juego

Los colores, marcos, texturas, letras y cursores de la web y de la wiki salen de `assets/ui/Theme.tres`
del juego. Son las variables `--g-*` de `src/styles/game-ui.css`, que **no se edita a mano**:

```bash
npm run game-ui        # la rehace leyendo ../vetus-rex, y también la de ../vetus-rex-wiki
npm run eval:game-ui   # avisa si la interfaz del juego cambió desde la última vez
npm run eval:ui        # abre todas las páginas en Edge, compu y celular, con datos de mentira (1 min)
npm run eval:emails    # dibuja los emails como los muestran Apple Mail, Gmail y Outlook
```

`game-ui` necesita Python con `pip install pillow fonttools brotli`.

- `src/index.css`: las medidas y las piezas compartidas (`.button-a`, `.button-b`, `.icon-btn`, `.input-field`,
  `.select-field`, `.medallion`, `.tag`). Las perillas del fondo son `--page` y `--page-ember`.
- Una ventana es `background: var(--g-window-bg)` (o `--g-window-low-bg` si mide menos de 260 px de alto) +
  `border: var(--g-window-border)` + `border-image: var(--g-window-frame)` + `box-shadow: var(--window-shadow)`.
- La portada es la excepción: la imagen va de borde a borde y sin marco, y la ventana se le mete encima
  (`--overlap` en `Home.css`; en la wiki, `--home-overlap`).
- El fondo es casi negro para que las ventanas se despeguen. El texto largo (noticias) va sin ventana, y las
  imágenes (noticias, galería) llevan el borde fino `--g-chat-frame`.
- Los emails usan las mismas piezas: `supabase/functions/README.md`.
- `src/styles/style.test.js` revisa todo esto: colores sueltos, variables sin definir, clases sin usar, contraste.

# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
