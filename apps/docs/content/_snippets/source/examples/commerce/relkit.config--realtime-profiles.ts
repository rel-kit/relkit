default: redis({ url: binding.secret("REALTIME_REDIS_URL") }),
agents: redis({ url: binding.secret("AGENT_STATE_REDIS_URL") }),
