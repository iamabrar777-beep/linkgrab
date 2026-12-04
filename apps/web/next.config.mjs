// NOTE: rewrites are resolved at build time, so API_URL must be set when building.
const API_URL = process.env.API_URL || "http://localhost:4000";

export default {
  transpilePackages: ["@linkgrab/shared"],
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }];
  },
};
