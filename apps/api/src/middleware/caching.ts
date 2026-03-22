import type { Request, Response, NextFunction } from "express";

interface CacheEntry {
  data: unknown;
  timestamp: number;
  ttl: number;
}

class MemoryCache {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly maxSize: number;
  private readonly defaultTtl: number;

  constructor(maxSize = 1000, defaultTtl = 300000) { // 5 minutes default TTL
    this.maxSize = maxSize;
    this.defaultTtl = defaultTtl;
  }

  getCacheSize(): number {
    return this.cache.size;
  }

  getMaxSize(): number {
    return this.maxSize;
  }

  getCacheKeys(): string[] {
    return Array.from(this.cache.keys());
  }

  get(key: string): unknown | null {
    const entry = this.cache.get(key);
    if (!entry) {
      return null;
    }

    const now = Date.now();
    if (now - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry.data;
  }

  set(key: string, data: unknown, ttl?: number): void {
    // Clean up expired entries if cache is getting full
    if (this.cache.size >= this.maxSize * 0.8) {
      this.cleanup();
    }

    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl: ttl ?? this.defaultTtl,
    });
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.ttl) {
        this.cache.delete(key);
      }
    }
  }

  clear(): void {
    this.cache.clear();
  }
}

const cache = new MemoryCache();

export const createCacheMiddleware = (options: {
  keyGenerator?: (req: Request) => string;
  ttl?: number;
  condition?: (req: Request) => boolean;
}) => {
  const { keyGenerator, ttl, condition } = options;

  return (req: Request, res: Response, next: NextFunction) => {
    // Skip caching if condition is not met
    if (condition && !condition(req)) {
      return next();
    }

    // Generate cache key
    const cacheKey = keyGenerator ? keyGenerator(req) : `${req.method}:${req.path}:${JSON.stringify(req.query)}`;

    // Try to get from cache
    const cachedData = cache.get(cacheKey);
    if (cachedData !== null) {
      res.setHeader("X-Cache", "HIT");
      res.setHeader("X-Cache-Key", cacheKey);
      return res.json(cachedData);
    }

    // Store original json method
    const originalJson = res.json.bind(res);

    // Override json method to cache the response
    res.json = (body: unknown) => {
      // Only cache successful responses
      if (res.statusCode >= 200 && res.statusCode < 300) {
        cache.set(cacheKey, body, ttl);
        res.setHeader("X-Cache", "MISS");
        res.setHeader("X-Cache-Key", cacheKey);
      }
      return originalJson(body);
    };

    next();
  };
};

export const clearCache = (pattern?: string): void => {
  if (!pattern) {
    cache.clear();
    return;
  }

  const keys = cache.getCacheKeys();
  for (const key of keys) {
    if (key.includes(pattern)) {
      // We need to clear the entire cache since we can't access private methods
      // This is a limitation of the current design
      cache.clear();
      break;
    }
  }
};

export const getCacheStats = () => {
  return {
    size: cache.getCacheSize(),
    maxSize: cache.getMaxSize(),
    entries: cache.getCacheKeys(),
  };
};
