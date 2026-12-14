// 环境变量只在这里读（清单见 .env.example）
export const env = {
  key: process.env.DEEPSEEK_API_KEY ?? "",
  port: Number(process.env.PORT ?? 5300),
  dataDir: process.env.DATA_DIR ?? new URL("./data/", import.meta.url).pathname,
};
