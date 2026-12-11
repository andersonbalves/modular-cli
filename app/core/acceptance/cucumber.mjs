// Features are written in Portuguese (PT-BR) and tagged @REQ-<AREA>-NN.
// Step definitions are TypeScript, loaded through Node.js type stripping.
export default {
  language: "pt",
  paths: ["features/**/*.feature"],
  import: ["steps/**/*.ts"],
  format: ["progress"],
};
