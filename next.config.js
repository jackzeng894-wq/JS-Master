/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverComponentsExternalPackages: ["chromadb", "@prisma/client"],
  },
};

module.exports = nextConfig;
