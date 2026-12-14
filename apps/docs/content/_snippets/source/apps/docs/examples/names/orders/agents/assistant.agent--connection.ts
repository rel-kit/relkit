export const assistant = defineAgent({
  runtime: langchain(),
  connection: "smart",
  model: "gpt-5-mini",
});
