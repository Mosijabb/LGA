// PostCSS requires a default export of the config object, so the anonymous
// default export (which eslint's import rule dislikes) is intentional here.
// eslint-disable-next-line import/no-anonymous-default-export
export default {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};