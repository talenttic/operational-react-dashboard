import type { Request, RequestHandler, Response } from "express";

export interface ValidationRule {
  type: "string" | "number" | "boolean" | "array" | "object";
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: RegExp;
  enum?: string[];
  items?: ValidationRule;
  properties?: Record<string, ValidationRule>;
  additionalProperties?: boolean;
}

export interface ValidationSchema {
  body?: Record<string, ValidationRule>;
  query?: Record<string, ValidationRule>;
  params?: Record<string, ValidationRule>;
  headers?: Record<string, ValidationRule>;
}

export interface ValidationError {
  field: string;
  code: string;
  message: string;
  value?: unknown;
}

export class InputValidator {
  private static sanitizeString(value: string): string {
    return value.trim().replace(/[<>]/g, "");
  }

  private static validateField(
    value: unknown,
    rule: ValidationRule,
    path: string,
  ): ValidationError[] {
    const errors: ValidationError[] = [];

    // Check required
    if (rule.required && (value === undefined || value === null)) {
      errors.push({
        field: path,
        code: "required",
        message: "Field is required",
        value,
      });
      return errors;
    }

    // Skip validation for undefined/null values if not required
    if (value === undefined || value === null) {
      return errors;
    }

    // Type validation
    switch (rule.type) {
      case "string":
        if (typeof value !== "string") {
          errors.push({
            field: path,
            code: "type",
            message: "Expected string",
            value,
          });
          break;
        }
        
        const sanitized = this.sanitizeString(value);
        if (rule.minLength && sanitized.length < rule.minLength) {
          errors.push({
            field: path,
            code: "minLength",
            message: `Minimum length is ${rule.minLength}`,
            value: sanitized,
          });
        }
        
        if (rule.maxLength && sanitized.length > rule.maxLength) {
          errors.push({
            field: path,
            code: "maxLength",
            message: `Maximum length is ${rule.maxLength}`,
            value: sanitized,
          });
        }
        
        if (rule.pattern && !rule.pattern.test(sanitized)) {
          errors.push({
            field: path,
            code: "pattern",
            message: "Value does not match required pattern",
            value: sanitized,
          });
        }
        
        if (rule.enum && !rule.enum.includes(sanitized)) {
          errors.push({
            field: path,
            code: "enum",
            message: `Value must be one of: ${rule.enum.join(", ")}`,
            value: sanitized,
          });
        }
        break;

      case "number":
        const numValue = typeof value === "string" ? parseFloat(value) : value;
        if (typeof numValue !== "number" || !Number.isFinite(numValue)) {
          errors.push({
            field: path,
            code: "type",
            message: "Expected number",
            value,
          });
          break;
        }
        
        if (rule.min !== undefined && numValue < rule.min) {
          errors.push({
            field: path,
            code: "min",
            message: `Minimum value is ${rule.min}`,
            value: numValue,
          });
        }
        
        if (rule.max !== undefined && numValue > rule.max) {
          errors.push({
            field: path,
            code: "max",
            message: `Maximum value is ${rule.max}`,
            value: numValue,
          });
        }
        break;

      case "boolean":
        if (typeof value !== "boolean") {
          errors.push({
            field: path,
            code: "type",
            message: "Expected boolean",
            value,
          });
        }
        break;

      case "array":
        if (!Array.isArray(value)) {
          errors.push({
            field: path,
            code: "type",
            message: "Expected array",
            value,
          });
          break;
        }
        
        if (rule.minLength && value.length < rule.minLength) {
          errors.push({
            field: path,
            code: "minLength",
            message: `Minimum array length is ${rule.minLength}`,
            value,
          });
        }
        
        if (rule.maxLength && value.length > rule.maxLength) {
          errors.push({
            field: path,
            code: "maxLength",
            message: `Maximum array length is ${rule.maxLength}`,
            value,
          });
        }
        
        if (rule.items) {
          for (let i = 0; i < value.length; i++) {
            const itemErrors = this.validateField(value[i], rule.items, `${path}[${i}]`);
            errors.push(...itemErrors);
          }
        }
        break;

      case "object":
        if (typeof value !== "object" || value === null || Array.isArray(value)) {
          errors.push({
            field: path,
            code: "type",
            message: "Expected object",
            value,
          });
          break;
        }
        
        if (rule.properties) {
          for (const [propName, propRule] of Object.entries(rule.properties)) {
            const propValue = (value as Record<string, unknown>)[propName];
            const propErrors = this.validateField(propValue, propRule, `${path}.${propName}`);
            errors.push(...propErrors);
          }
        }
        
        if (rule.additionalProperties === false) {
          const allowedProps = rule.properties ? Object.keys(rule.properties) : [];
          for (const key of Object.keys(value)) {
            if (!allowedProps.includes(key)) {
              errors.push({
                field: `${path}.${key}`,
                code: "additionalProperties",
                message: `Property "${key}" is not allowed`,
                value: (value as Record<string, unknown>)[key],
              });
            }
          }
        }
        break;
    }

    return errors;
  }

  private static validateSchema(
    data: Record<string, unknown>,
    schema: Record<string, ValidationRule>,
    location: string,
  ): ValidationError[] {
    const errors: ValidationError[] = [];

    for (const [field, rule] of Object.entries(schema)) {
      const value = data[field];
      const fieldErrors = this.validateField(value, rule, `${location}.${field}`);
      errors.push(...fieldErrors);
    }

    return errors;
  }

  static createMiddleware(schema: ValidationSchema): RequestHandler {
    return (req: Request, res: Response, next: () => void) => {
      const errors: ValidationError[] = [];

      if (schema.body) {
        errors.push(...this.validateSchema(req.body || {}, schema.body, "body"));
      }

      if (schema.query) {
        errors.push(...this.validateSchema(req.query || {}, schema.query, "query"));
      }

      if (schema.params) {
        errors.push(...this.validateSchema(req.params || {}, schema.params, "params"));
      }

      if (schema.headers) {
        errors.push(...this.validateSchema(req.headers || {}, schema.headers, "headers"));
      }

      if (errors.length > 0) {
        res.status(400).json({
          ok: false,
          error: "Validation failed",
          errorInfo: {
            code: "validation_error",
            message: "Input validation failed",
            details: {
              errors,
            },
          },
        });
        return;
      }

      next();
    };
  }
}

// Common validation rules
export const commonRules = {
  email: {
    type: "string" as const,
    required: true,
    pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    maxLength: 255,
  },
  
  password: {
    type: "string" as const,
    required: true,
    minLength: 8,
    maxLength: 128,
  },
  
  role: {
    type: "string" as const,
    required: true,
    enum: ["admin", "user", "viewer"],
  },

  userRole: {
    type: "string" as const,
    required: true,
    enum: ["admin", "user"],
  },
  
  id: {
    type: "string" as const,
    required: true,
    minLength: 1,
    maxLength: 100,
  },
  
  name: {
    type: "string" as const,
    required: true,
    minLength: 1,
    maxLength: 100,
  },
  
  limit: {
    type: "number" as const,
    min: 1,
    max: 1000,
  },
  
  offset: {
    type: "number" as const,
    min: 0,
  },
  
  filePath: {
    type: "string" as const,
    required: true,
    pattern: /^[a-zA-Z0-9._/-]+$/,
    maxLength: 500,
  },
  
  permission: {
    type: "string" as const,
    required: true,
    pattern: /^[a-zA-Z0-9:_-]+$/,
    maxLength: 100,
  },
  
  resetToken: {
    type: "string" as const,
    required: true,
    minLength: 20,
    maxLength: 256,
  },
  
  subjectType: {
    type: "string" as const,
    required: true,
    enum: ["user", "role"],
  },
  
  subjectId: {
    type: "string" as const,
    required: true,
    minLength: 1,
    maxLength: 100,
  },
  
  status: {
    type: "string" as const,
    enum: ["active", "inactive"],
  },
  
  provider: {
    type: "string" as const,
    enum: ["direct", "oidc", "saml"],
  },
  
  action: {
    type: "string" as const,
    required: true,
    pattern: /^[a-zA-Z0-9._-]+$/,
    maxLength: 100,
  },
  
  entityType: {
    type: "string" as const,
    required: true,
    pattern: /^[a-zA-Z0-9._-]+$/,
    maxLength: 100,
  },
  
  entityId: {
    type: "string" as const,
    required: true,
    minLength: 1,
    maxLength: 100,
  },
  
  timestamp: {
    type: "string" as const,
    pattern: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z?$/,
  },
  
  correlationId: {
    type: "string" as const,
    pattern: /^[a-zA-Z0-9-]+$/,
    maxLength: 100,
  },
  
  traceId: {
    type: "string" as const,
    pattern: /^[a-zA-Z0-9-]+$/,
    maxLength: 100,
  },
  
  level: {
    type: "string" as const,
    enum: ["debug", "info", "warn", "error"],
  },
  
  direction: {
    type: "string" as const,
    enum: ["in", "out", "internal"],
  },
  
  source: {
    type: "string" as const,
    pattern: /^[a-zA-Z0-9._-]+$/,
    maxLength: 100,
  },
  
  method: {
    type: "string" as const,
    enum: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  },
  
  path: {
    type: "string" as const,
    pattern: /^\/[a-zA-Z0-9._/-]*$/,
    maxLength: 500,
  },
  
  statusCode: {
    type: "number" as const,
    min: 100,
    max: 599,
  },
  
  format: {
    type: "string" as const,
    enum: ["json", "csv"],
  },
  
  retentionDays: {
    type: "number" as const,
    min: 1,
    max: 3650,
  },
  
  purgeIntervalMinutes: {
    type: "number" as const,
    min: 1,
    max: 1440,
  },
  
  purgeEnabled: {
    type: "boolean" as const,
  },
  
  redactionEnabled: {
    type: "boolean" as const,
  },
};

// Schema definitions for common endpoints
export const schemas = {
  login: {
    body: {
      provider: commonRules.provider,
      email: commonRules.email,
      password: commonRules.password,
    },
  },
  
  createRole: {
    body: {
      name: commonRules.name,
      description: {
        type: "string" as const,
        maxLength: 500,
      },
    },
  },
  
  updateRole: {
    params: {
      id: commonRules.id,
    },
    body: {
      name: {
        ...commonRules.name,
        required: false,
      },
      description: {
        type: "string" as const,
        maxLength: 500,
        required: false,
      },
    },
  },
  
  setRolePermissions: {
    params: {
      id: commonRules.id,
    },
    body: {
      permissions: {
        type: "array" as const,
        items: commonRules.permission,
        maxLength: 100,
      },
    },
  },
  
  setUserRoles: {
    params: {
      userId: commonRules.id,
    },
    body: {
      roles: {
        type: "array" as const,
        items: commonRules.role,
        maxLength: 10,
      },
    },
  },

  listUsers: {
    query: {
      limit: commonRules.limit,
      offset: commonRules.offset,
      search: {
        type: "string" as const,
        maxLength: 120,
      },
    },
  },

  createUser: {
    body: {
      email: commonRules.email,
      name: commonRules.name,
      role: commonRules.userRole,
      password: commonRules.password,
    },
  },

  updateUser: {
    params: {
      id: commonRules.id,
    },
    body: {
      name: {
        ...commonRules.name,
        required: false,
      },
      role: {
        ...commonRules.userRole,
        required: false,
      },
      password: {
        ...commonRules.password,
        required: false,
      },
    },
  },

  createPasswordLink: {
    params: {
      id: commonRules.id,
    },
    body: {
      sendEmail: {
        type: "boolean" as const,
        required: false,
      },
    },
  },

  passwordReset: {
    body: {
      token: commonRules.resetToken,
      password: commonRules.password,
    },
  },
  
  upsertFilePermission: {
    body: {
      filePath: commonRules.filePath,
      subjectType: commonRules.subjectType,
      subjectId: commonRules.subjectId,
      permission: commonRules.permission,
    },
  },
  
  updatePluginStatus: {
    params: {
      pluginId: commonRules.id,
    },
    body: {
      status: commonRules.status,
    },
  },
  
  updateLoggingSettings: {
    body: {
      retentionDays: commonRules.retentionDays,
      exportRetentionDays: commonRules.retentionDays,
      purgeIntervalMinutes: commonRules.purgeIntervalMinutes,
      purgeEnabled: commonRules.purgeEnabled,
      redactionEnabled: commonRules.redactionEnabled,
    },
  },
  
  listLogs: {
    query: {
      limit: commonRules.limit,
      level: commonRules.level,
      source: commonRules.source,
      direction: commonRules.direction,
      method: commonRules.method,
      path: commonRules.path,
      actor: commonRules.name,
      query: {
        type: "string" as const,
        maxLength: 500,
      },
      correlationId: commonRules.correlationId,
      traceId: commonRules.traceId,
      statusMin: commonRules.statusCode,
      statusMax: commonRules.statusCode,
      from: commonRules.timestamp,
      to: commonRules.timestamp,
    },
  },
  
  exportLogs: {
    query: {
      limit: commonRules.limit,
      level: commonRules.level,
      source: commonRules.source,
      direction: commonRules.direction,
      method: commonRules.method,
      path: commonRules.path,
      actor: commonRules.name,
      query: {
        type: "string" as const,
        maxLength: 500,
      },
      correlationId: commonRules.correlationId,
      traceId: commonRules.traceId,
      statusMin: commonRules.statusCode,
      statusMax: commonRules.statusCode,
      from: commonRules.timestamp,
      to: commonRules.timestamp,
      format: commonRules.format,
    },
  },
  
  listExportEvents: {
    query: {
      limit: commonRules.limit,
      owner: commonRules.name,
      format: commonRules.format,
      from: commonRules.timestamp,
      to: commonRules.timestamp,
    },
  },
  
  createSavedView: {
    body: {
      name: {
        type: "string" as const,
        required: true,
        minLength: 1,
        maxLength: 80,
      },
      filters: {
        type: "object" as const,
        properties: {
          limit: commonRules.limit,
          level: commonRules.level,
          source: commonRules.source,
          direction: commonRules.direction,
          method: commonRules.method,
          path: commonRules.path,
          actor: commonRules.name,
          query: {
            type: "string" as const,
            maxLength: 500,
          },
          correlationId: commonRules.correlationId,
          traceId: commonRules.traceId,
          statusMin: commonRules.statusCode,
          statusMax: commonRules.statusCode,
          from: commonRules.timestamp,
          to: commonRules.timestamp,
        },
        additionalProperties: false,
      },
    },
  },
  
  revokeSession: {
    params: {
      id: commonRules.id,
    },
    body: {
      reason: {
        type: "string" as const,
        maxLength: 200,
      },
    },
  },
  
  auditList: {
    query: {
      limit: commonRules.limit,
      action: commonRules.action,
      actor: commonRules.name,
      entity: {
        type: "string" as const,
        maxLength: 200,
      },
      entityType: commonRules.entityType,
      entityId: commonRules.entityId,
      from: commonRules.timestamp,
      to: commonRules.timestamp,
    },
  },
  
  activityAuditList: {
    query: {
      limit: commonRules.limit,
      category: {
        type: "string" as const,
        enum: ["auth", "admin"],
      },
      action: commonRules.action,
      status: {
        type: "string" as const,
        enum: ["success", "failure"],
      },
      actor: commonRules.name,
      from: commonRules.timestamp,
      to: commonRules.timestamp,
    },
  },
};
