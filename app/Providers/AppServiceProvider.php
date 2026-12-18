<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void {}

    public function boot(): void
    {
        $this->registerRateLimiters();

        if ($this->app->environment('production')) {
            URL::forceScheme('https');
        }
    }

    private function registerRateLimiters(): void
    {
        $tooManyMessage = '操作太頻繁，請稍後再試';

        // 兩個登入入口共用同一個額度（每 IP 每分鐘 5 次，成功與失敗都計）
        RateLimiter::for('login', fn (Request $request) => Limit::perMinute(5)
            ->by($request->ip())
            ->response(fn (Request $request, array $headers) => $request->is('api/*') || $request->expectsJson()
                ? response()->json(['message' => $tooManyMessage], 429, $headers)
                : back()->withErrors(['email' => $tooManyMessage])->withHeaders($headers)));

        RateLimiter::for('reports', fn (Request $request) => Limit::perMinute(10)
            ->by($request->ip())
            ->response(fn (Request $request, array $headers) => response()->json(['message' => $tooManyMessage], 429, $headers)));
    }
}
