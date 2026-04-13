export const createLogEvent = (partial) => {
    return {
        id: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        ...partial,
    };
};
