import { Component, computed, inject, output, signal, type OnInit, type Type } from '@angular/core';
import { NgComponentOutlet } from '@angular/common';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { confirmAction } from '../../model/confirm';
import { clickExternalHref } from '../../model/external-links';
import { DurationPipe } from '../../pipes/duration.pipe';
import { AppService } from '../../service/app.service';
import { LayoutService } from '../../service/layout.service';
import { LocalstorageService } from '../../service/localstorage.service';
import { BackupComponent } from '../backup/backup.component';
import { IconTilesinfoComponent } from '../icons/icon-tilesinfo.component';
import { IconSettingsComponent } from '../icons/icon-settings.component';
import { IconZenComponent } from '../icons/icon-zen.component';
import { IconHintComponent } from '../icons/icon-hint.component';
import { IconLogoComponent } from '../icons/icon-logo.component';
import { IconRestartComponent } from '../icons/icon-restart.component';
import { IconPauseComponent } from '../icons/icon-pause.component';
import { IconShuffleComponent } from '../icons/icon-shuffle.component';
import { IconUndoComponent } from '../icons/icon-undo.component';
import { IconCalendarComponent } from '../icons/icon-calendar.component';
import { environment } from '../../../environments/environment';

const APP_DIALOG_TABS = [
	{ id: 'about', name: 'ABOUT' },
	{ id: 'shortcuts', name: 'SHORTCUTS' },
	{ id: 'stats', name: 'STATS' },
	{ id: 'data', name: 'DATA' }
];

interface StatEntry {
	name: string;
	winCount?: number;
	loseCount?: number;
	bestTime?: number;
	averageTime?: number;
}

interface Stat {
	items: Array<StatEntry>;
	winCount: number;
	loseCount: number;
}

@Component({
	selector: 'app-dialog-content',
	templateUrl: './app-dialog-content.component.html',
	styleUrls: ['./app-dialog-content.component.scss'],
	imports: [TranslatePipe, DurationPipe, NgComponentOutlet, BackupComponent]
})
export class AppDialogContentComponent implements OnInit {
	readonly showTutorial = output();
	readonly stats = signal<Stat>({
		items: [],
		winCount: 0,
		loseCount: 0
	});

	readonly app = inject(AppService);
	readonly tabs = APP_DIALOG_TABS;
	readonly selectedTab = signal<string>(this.app.getCachedValue('appDialog.selectedTab') as string | undefined ?? APP_DIALOG_TABS[0].id);
	private readonly layoutService = inject(LayoutService);
	private readonly storage = inject(LocalstorageService);
	private readonly translate = inject(TranslateService);

	readonly shortcuts = computed<Array<{ icon: Type<unknown>; key: string; altKey?: string; name: string }>>(() => [
		{ icon: IconHintComponent, key: 'T', name: 'HINT' },
		{ icon: IconShuffleComponent, key: 'M', name: 'SHUFFLE' },
		{ icon: IconUndoComponent, key: 'U', name: 'UNDO' },
		{ icon: IconRestartComponent, key: 'N', name: 'RESTART' },
		{ icon: IconPauseComponent, key: 'P', altKey: 'Space', name: 'PAUSE' },
		{ icon: IconTilesinfoComponent, key: 'I', name: 'TILES_INFO' },
		{ icon: IconSettingsComponent, key: 'S', name: 'SETTINGS' },
		{ icon: IconZenComponent, key: 'Z', name: 'ZEN_MODE' },
		{ icon: IconLogoComponent, key: 'H', name: 'HELP' },
		...(environment.daily && this.app.settings.showDailyChallenge() ? [{ icon: IconCalendarComponent, key: 'D', name: 'DAILY_CHALLENGE' }] : [])
	]);

	ngOnInit(): void {
		this.stats.set(this.buildStats());
	}

	setSelectedTab(tab: string): void {
		this.selectedTab.set(tab);
		this.app.cacheValue('appDialog.selectedTab', tab);
	}

	private buildStats(): Stat {
		const items: Array<StatEntry> = [];
		let winCount = 0;
		let loseCount = 0;
		const scores = this.storage.getScores();
		for (const layout of this.layoutService.layouts.items) {
			const score = scores.get(layout.id);
			if (!score) {
				continue;
			}
			winCount += score.winCount ?? 0;
			loseCount += score.loseCount ?? 0;
			items.push(
				{
					name: layout.name,
					winCount: score.winCount,
					loseCount: score.loseCount,
					bestTime: score.bestTime,
					averageTime: score.playTime && score.winCount && score.winCount > 0 ? (score.playTime / score.winCount) : undefined
				}
			);
		}
		return { winCount, loseCount, items };
	}

	clearTimes(): void {
		// every stored record, not just the ones a layout still exists for - deleted layouts leave theirs behind
		for (const id of this.storage.getScores().keys()) {
			this.storage.clearScore(id);
		}
	}

	async clearTimesClick(): Promise<void> {
		if (!await confirmAction(this.translate.instant('BEST_TIMES_CLEAR_SURE'))) {
			return;
		}
		this.clearTimes();
		this.stats.set({
			items: [],
			winCount: 0,
			loseCount: 0
		});
	}

	protected readonly clickExternalHref = clickExternalHref;
}
