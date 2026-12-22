export default {
  async scheduled(_event, env) {
    const response = await fetch(env.RENDER_HEALTH_URL, {
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Render House Bot endpoint returned HTTP ${response.status}`);
    }

    const status = await response.json();
    if (status.enabled !== true || status.quickMatch !== true) {
      throw new Error("Render House Bot or Quick Match is disabled");
    }
  },
};
