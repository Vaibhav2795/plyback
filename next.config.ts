import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Stop `next dev` from writing an AGENTS.md into the project.
  agentRules: false,
  // Metadata goes in the <head> for every visitor, not streamed in later, so any link-preview
  // crawler (WhatsApp, Facebook, Slack…) and a plain `curl` see the og:* and twitter:* tags.
  htmlLimitedBots: /.*/,
  async headers() {
    return [
      {
        // The engine files never change for a given version, so cache them for a year.
        source: '/engine/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
};

export default nextConfig;
