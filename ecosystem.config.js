// PM2 process file for VPS hosting:  pm2 start ecosystem.config.js && pm2 save
module.exports = {
  apps: [
    {
      name: "p2p-admin",
      script: "node_modules/next/dist/bin/next",
      args: "start -p 3000",
      cwd: __dirname,
      env: { NODE_ENV: "production" },
      max_memory_restart: "800M",
    },
  ],
};
