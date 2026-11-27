import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatSidenavModule,
    MatListModule,
    MatIconModule,
    MatToolbarModule,
  ],
  template: `
    <mat-toolbar color="primary">📁 Arsip Jaminan</mat-toolbar>
    <mat-sidenav-container style="height: calc(100vh - 64px)">
      <mat-sidenav mode="side" opened style="width: 220px">
        <mat-nav-list>
          <a mat-list-item routerLink="/dashboard" routerLinkActive="active">
            <mat-icon matListItemIcon>dashboard</mat-icon>
            <span matListItemTitle>Dashboard</span>
          </a>
          <a mat-list-item routerLink="/loans" routerLinkActive="active">
            <mat-icon matListItemIcon>description</mat-icon>
            <span matListItemTitle>Daftar Pinjaman</span>
          </a>
          <a mat-list-item routerLink="/loans/new" routerLinkActive="active">
            <mat-icon matListItemIcon>add_box</mat-icon>
            <span matListItemTitle>Input Berkas</span>
          </a>
          <a mat-list-item routerLink="/slots" routerLinkActive="active">
            <mat-icon matListItemIcon>inventory_2</mat-icon>
            <span matListItemTitle>Lokasi Penyimpanan</span>
          </a>
          <a mat-list-item routerLink="/backup" routerLinkActive="active">
            <mat-icon matListItemIcon>backup</mat-icon>
            <span matListItemTitle>Backup &amp; Restore</span>
          </a>
        </mat-nav-list>
      </mat-sidenav>
      <mat-sidenav-content style="padding: 24px">
        <router-outlet />
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: [
    `
      .active {
        background: rgba(63, 81, 181, 0.12);
      }
    `,
  ],
})
export class App {}
