<?php

namespace App\Http\Middleware;

use App\Models\QcInspection;
use Illuminate\Foundation\Inspiring;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Middleware;
use Tighten\Ziggy\Ziggy;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        [$message, $author] = str(Inspiring::quotes()->random())->explode('-');
        $userIsLoggedIn = $request->user() !== null;
        $user = $request->user();

        $viewPermissions = $user?->cachedPermissionNames()
            ->filter(fn ($permission): bool => Str::endsWith($permission, '.viewAny'))
            ->mapWithKeys(fn ($permission): array => [Str::beforeLast($permission, '.') => true])
            ->all() ?? [];

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'quote' => ['message' => trim($message), 'author' => trim($author)],
            'auth' => [
                'user' => $request->user(),
                'viewPermissions' => $viewPermissions,
            ],
            'qcNeedsActionCount' => fn (): ?int => ($viewPermissions['qc_inspection'] ?? false)
                ? QcInspection::needsAction()->count()
                : null,
            'uri' => $request->route()?->uri,
            'ziggy' => fn (): array => [
                ...(new Ziggy)->toArray(),
                'location' => $request->url(),
            ],
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
            'flash' => function () {
                return [
                    'success' => session('success'),
                    'error' => session('error'),
                ];
            },
        ];
    }
}
