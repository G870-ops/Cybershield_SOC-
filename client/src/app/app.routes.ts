import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';

export const routes: Routes = [
  {
    path: '',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/landing/landing.component').then((m) => m.LandingComponent),
    title: 'CyberShield SOC — Incident Response Training',
  },
  {
    path: 'lobby',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/lobby/lobby.component').then((m) => m.LobbyComponent),
    title: 'Workspace — CyberShield SOC',
  },
  {
    path: 'soc-console',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/soc-console/soc-console.component').then((m) => m.SocConsoleComponent),
    title: 'SOC Console — CyberShield SOC',
  },
  {
    path: 'arena',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/arena/arena.component').then((m) => m.ArenaComponent),
    title: 'Active Shift — CyberShield SOC',
  },
  {
    path: 'debrief/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/debrief/debrief.component').then((m) => m.DebriefComponent),
    title: 'Incident Report — CyberShield SOC',
  },
  {
    path: 'leaderboard',
    loadComponent: () =>
      import('./features/leaderboard/leaderboard.component').then((m) => m.LeaderboardComponent),
    title: 'Leaderboard — CyberShield SOC',
  },
  {
    path: 'cheatsheets',
    loadComponent: () =>
      import('./features/cheatsheets/cheatsheets.component').then((m) => m.CheatsheetsComponent),
    title: 'Field Manual — CyberShield SOC',
  },
  {
    path: 'about',
    loadComponent: () =>
      import('./features/about/about.component').then((m) => m.AboutComponent),
    title: 'About — CyberShield SOC',
  },
  {
    path: '**',
    redirectTo: '',
  },
];
