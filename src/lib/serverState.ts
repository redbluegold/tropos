import { TtlCache } from "./cache";
import { SlidingWindowRateLimiter } from "./rateLimit";
import type { AirQualityBundle, LocationContext } from "./schemas";

export const airQualityCache = new TtlCache<AirQualityBundle>(10 * 60 * 1000, 200);
export const locationContextCache = new TtlCache<LocationContext>(15 * 60 * 1000, 200);
export const groundSensorsCache = new TtlCache<unknown>(10 * 60 * 1000, 200);

export const airQualityLimiter = new SlidingWindowRateLimiter(60, 60_000);
export const geocodeLimiter = new SlidingWindowRateLimiter(60, 60_000);
export const locationContextLimiter = new SlidingWindowRateLimiter(60, 60_000);
export const groundSensorsLimiter = new SlidingWindowRateLimiter(60, 60_000);
export const analyzeLimiter = new SlidingWindowRateLimiter(20, 60_000);
