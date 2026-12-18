<?php

use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\RequireAdmin;
use App\Http\Middleware\RequireEditorOrAdmin;
use App\Http\Middleware\SecurityHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->web(append: [
            HandleInertiaRequests::class,
        ]);
        $middleware->trustProxies(at: '*');
        $middleware->prepend(SecurityHeaders::class);
        $middleware->statefulApi();
        $middleware->validateCsrfTokens(except: [
            'webhook/line',
        ]);
        $middleware->alias([
            'editor.or.admin' => RequireEditorOrAdmin::class,
            'admin.only' => RequireAdmin::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        //
    })->create();
