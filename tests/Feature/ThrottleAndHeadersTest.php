<?php

namespace Tests\Feature;

use App\Models\Song;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class ThrottleAndHeadersTest extends TestCase
{
    use RefreshDatabase;

    private function attemptWebLogin()
    {
        return $this->post('/login', ['email' => 'nobody@example.com', 'password' => 'wrong-password']);
    }

    private function attemptApiLogin()
    {
        return $this->postJson('/api/admin/login', ['email' => 'nobody@example.com', 'password' => 'wrong-password']);
    }

    // ── 驗收 1：登入額度（兩入口共用、每 IP 每分鐘 5 次、所有請求都計） ──

    public function test_login_endpoints_share_five_per_minute_quota(): void
    {
        $this->attemptWebLogin();
        $this->attemptApiLogin();
        $this->attemptWebLogin();
        $this->attemptApiLogin();
        $this->attemptWebLogin();

        $this->attemptApiLogin()->assertStatus(429);
    }

    public function test_api_login_over_quota_returns_429_json_without_accept_header(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->post('/api/admin/login', ['email' => 'nobody@example.com', 'password' => 'x']);
        }

        $this->post('/api/admin/login', ['email' => 'nobody@example.com', 'password' => 'x'])
            ->assertStatus(429)
            ->assertJson(['message' => '操作太頻繁，請稍後再試']);
    }

    public function test_web_login_over_quota_redirects_back_with_email_error(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->attemptWebLogin();
        }

        $this->from('/login')->post('/login', ['email' => 'nobody@example.com', 'password' => 'x'])
            ->assertRedirect('/login')
            ->assertSessionHasErrors(['email' => '操作太頻繁，請稍後再試']);
    }

    public function test_login_quota_counts_malformed_requests_and_recovers_after_a_minute(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/admin/login', [])->assertStatus(422);
        }
        $this->attemptApiLogin()->assertStatus(429);

        $this->travel(61)->seconds();

        $this->attemptApiLogin()->assertStatus(422);
    }

    public function test_successful_login_does_not_reset_the_quota(): void
    {
        User::factory()->create(['email' => 'a@example.com', 'password' => 'password123', 'role' => 'admin']);

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/admin/login', ['email' => 'a@example.com', 'password' => 'password123'])->assertOk();
        }

        $this->postJson('/api/admin/login', ['email' => 'a@example.com', 'password' => 'password123'])->assertStatus(429);
    }

    // ── 驗收 2：回報額度（每 IP 每分鐘 10 次，與登入分開計） ──

    public function test_report_quota_is_ten_per_minute_and_separate_from_login(): void
    {
        $song = Song::factory()->published()->create();

        for ($i = 0; $i < 5; $i++) {
            $this->attemptApiLogin();
        }

        for ($i = 0; $i < 10; $i++) {
            $this->postJson("/api/songs/{$song->id}/reports", ['report_type' => 'other'])->assertCreated();
        }

        $this->postJson("/api/songs/{$song->id}/reports", ['report_type' => 'other'])->assertStatus(429);
    }

    public function test_invalid_report_requests_also_count(): void
    {
        $song = Song::factory()->published()->create();

        for ($i = 0; $i < 10; $i++) {
            $this->postJson("/api/songs/{$song->id}/reports", [])->assertStatus(422);
        }

        $this->postJson("/api/songs/{$song->id}/reports", ['report_type' => 'other'])->assertStatus(429);
    }

    // ── 驗收 8：額度依真實 IP（X-Forwarded-For）而非代理 IP ──

    public function test_quota_is_per_forwarded_client_ip(): void
    {
        $proxy = ['REMOTE_ADDR' => '10.0.0.1'];

        for ($i = 0; $i < 5; $i++) {
            $this->withServerVariables($proxy)->postJson('/api/admin/login', ['email' => 'a@example.com', 'password' => 'x'], ['X-Forwarded-For' => '203.0.113.1']);
        }

        $this->withServerVariables($proxy)
            ->postJson('/api/admin/login', ['email' => 'a@example.com', 'password' => 'x'], ['X-Forwarded-For' => '203.0.113.1'])
            ->assertStatus(429);

        $this->withServerVariables($proxy)
            ->postJson('/api/admin/login', ['email' => 'a@example.com', 'password' => 'x'], ['X-Forwarded-For' => '203.0.113.2'])
            ->assertStatus(422);
    }

    // ── 驗收 5：憑證 30 天 ──

    public function test_token_older_than_30_days_is_rejected(): void
    {
        $user = User::factory()->create(['role' => 'admin']);
        $token = $user->createToken('admin')->plainTextToken;
        PersonalAccessToken::query()->update(['created_at' => now()->subDays(31)]);

        $this->withToken($token)->getJson('/api/admin/me')->assertStatus(401);
    }

    public function test_token_younger_than_30_days_is_accepted(): void
    {
        $user = User::factory()->create(['role' => 'admin']);
        $token = $user->createToken('admin')->plainTextToken;
        PersonalAccessToken::query()->update(['created_at' => now()->subDays(29)]);

        $this->withToken($token)->getJson('/api/admin/me')->assertOk();
    }

    // ── 驗收 6：安全標頭（web、api、404、429） ──

    private function assertSecurityHeaders($response): void
    {
        $response->assertHeader('Strict-Transport-Security', 'max-age=31536000');
        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertHeader('X-Frame-Options', 'SAMEORIGIN');
        $response->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->assertHeaderMissing('X-Powered-By');
    }

    public function test_web_page_has_security_headers(): void
    {
        $this->assertSecurityHeaders($this->get('/'));
    }

    public function test_api_response_has_security_headers(): void
    {
        $this->assertSecurityHeaders($this->getJson('/api/health-check'));
    }

    public function test_not_found_response_has_security_headers(): void
    {
        $this->assertSecurityHeaders($this->getJson('/api/songs/999999'));
    }

    public function test_throttled_response_has_security_headers(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->attemptApiLogin();
        }

        $this->assertSecurityHeaders($this->attemptApiLogin()->assertStatus(429));
    }

    public function test_cors_preflight_response_has_security_headers(): void
    {
        $response = $this->call('OPTIONS', '/api/songs', [], [], [], [
            'HTTP_ORIGIN' => 'https://example.com',
            'HTTP_ACCESS_CONTROL_REQUEST_METHOD' => 'GET',
        ]);

        $response->assertHeader('Access-Control-Allow-Origin');
        $this->assertSecurityHeaders($response);
    }
}
