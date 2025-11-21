/**
 * Custom error classes for type-safe error handling
 * Replaces generic 'error: any' throughout the codebase
 */

/**
 * Base application error
 * All custom errors should extend this class
 */
export class AppError extends Error {
    public readonly statusCode: number;
    public readonly isOperational: boolean;

    constructor(
        statusCode: number,
        message: string,
        isOperational = true
    ) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;

        // Maintains proper stack trace for where error was thrown
        Object.setPrototypeOf(this, AppError.prototype);
        Error.captureStackTrace(this, this.constructor);
    }
}

/**
 * 404 Not Found errors
 */
export class NotFoundError extends AppError {
    constructor(resource: string) {
        super(404, `${resource} not found`);
        Object.setPrototypeOf(this, NotFoundError.prototype);
    }
}

/**
 * 400 Bad Request / Validation errors
 */
export class ValidationError extends AppError {
    constructor(message: string) {
        super(400, message);
        Object.setPrototypeOf(this, ValidationError.prototype);
    }
}

/**
 * 401 Unauthorized errors
 */
export class UnauthorizedError extends AppError {
    constructor(message = 'Unauthorized') {
        super(401, message);
        Object.setPrototypeOf(this, UnauthorizedError.prototype);
    }
}

/**
 * 403 Forbidden errors
 */
export class ForbiddenError extends AppError {
    constructor(message = 'Forbidden') {
        super(403, message);
        Object.setPrototypeOf(this, ForbiddenError.prototype);
    }
}

/**
 * 409 Conflict errors (e.g., concurrent modification)
 */
export class ConflictError extends AppError {
    constructor(message: string) {
        super(409, message);
        Object.setPrototypeOf(this, ConflictError.prototype);
    }
}

/**
 * Combat-specific errors
 */
export class CombatError extends AppError {
    constructor(message: string) {
        super(400, message);
        Object.setPrototypeOf(this, CombatError.prototype);
    }
}

/**
 * Quest-specific errors
 */
export class QuestError extends AppError {
    constructor(message: string) {
        super(400, message);
        Object.setPrototypeOf(this, QuestError.prototype);
    }
}

/**
 * Shop/inventory errors
 */
export class ShopError extends AppError {
    constructor(message: string) {
        super(400, message);
        Object.setPrototypeOf(this, ShopError.prototype);
    }
}

/**
 * Type guard to check if error is an AppError
 */
export function isAppError(error: unknown): error is AppError {
    return error instanceof AppError;
}

/**
 * Type guard to check if error is operational (safe to send to client)
 */
export function isOperationalError(error: unknown): boolean {
    return isAppError(error) && error.isOperational;
}
