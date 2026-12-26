import { defineConfig } from "vite";

export default defineConfig({
  server: {
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem,csv}",
        "**/.git/**",
        "browser.json",
        "oauth.json",
        "failed_songs.json",
      ],
    },
  },
});
