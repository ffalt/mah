import { provideHttpClientTesting } from '@angular/common/http/testing';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { provideHttpClient } from '@angular/common/http';
import { AppService } from '../../service/app.service';
import { SvgdefService } from '../../service/svgdef.service';
import { GameComponent } from './game-component.component';
import { By } from '@angular/platform-browser';
import { GAME_MODE_EASY, GAME_MODE_EXPERT, GAME_MODE_STANDARD, STATES } from '../../model/consts';
import { type BUILD_MODE_ID, MODE_RANDOM, MODE_SOLVABLE } from '../../model/builder';
import { Settings } from '../../model/settings';
import { environment } from '../../../environments/environment';
import { Stone } from '../../model/stone';
import type { Place } from '../../model/types';
import { describe, beforeEach, it, expect, vi } from 'vitest';

describe('GameComponent', () => {
	let component: GameComponent;
	let fixture: ComponentFixture<GameComponent>;
	let appService: AppService;

	// mutating plain component/game fields does not mark the view dirty under
	// zoneless change detection, so mark it explicitly before running CD
	function detectChanges(): void {
		fixture.changeDetectorRef.markForCheck();
		fixture.detectChanges();
	}

	function overrideBoardWithUndo(): void {
		component.game.board.undo.set([[0, 0, 0], [0, 0, 0]] as Array<Place>);
		vi.spyOn(component.game.board, 'reset').mockImplementation(vi.fn());
		vi.spyOn(component.game.board, 'clearMatches').mockImplementation(vi.fn());
	}

	beforeEach(async () =>
		TestBed.configureTestingModule({
			imports: [GameComponent],
			providers: [provideTranslateService(), provideHttpClient(), provideHttpClientTesting(), SvgdefService, AppService]
		}).compileComponents());

	beforeEach(() => {
		fixture = TestBed.createComponent(GameComponent);
		component = fixture.componentInstance;
		appService = TestBed.inject(AppService);
		appService.settings.tutorialCompleted.set(true);
		fixture.detectChanges();
	});

	it('should create', async () => {
		expect(component).toBeTruthy();
	});

	it('should initialize with correct values', () => {
		expect(component.game).toBe(appService.game);
		expect(component.title).toBe(`${appService.name} v${environment.version}`);
	});

	it('should handle key events', () => {
		// Spy on methods that should be called
		const appDialogSpy = vi.spyOn(component.appDialog(), 'toggle');
		const infoSpy = vi.spyOn(component.info(), 'toggle');
		const settingsSpy = vi.spyOn(component.settings(), 'toggle');
		const hintSpy = vi.spyOn(component.game, 'hint');
		const shuffleSpy = vi.spyOn(component.game, 'shuffle');
		const backSpy = vi.spyOn(component.game, 'back');
		const pauseSpy = vi.spyOn(component.game, 'pause');
		const resumeSpy = vi.spyOn(component.game, 'resume');
		const isRunningSpy = vi.spyOn(component.game, 'isRunning').mockReturnValue(true);
		const isPausedSpy = vi.spyOn(component.game, 'isPaused').mockReturnValue(false);

		// Test different key handlers
		component.handleKeyDownEventKey('h');
		expect(appDialogSpy).toHaveBeenCalled();

		component.handleKeyDownEventKey('i');
		expect(infoSpy).toHaveBeenCalled();

		component.handleKeyDownEventKey('s');
		expect(settingsSpy).toHaveBeenCalled();

		component.handleKeyDownEventKey('t');
		expect(hintSpy).toHaveBeenCalled();

		component.handleKeyDownEventKey('m');
		expect(shuffleSpy).toHaveBeenCalled();

		component.handleKeyDownEventKey('u');
		expect(backSpy).toHaveBeenCalled();

		component.handleKeyDownEventKey('p');
		expect(pauseSpy).toHaveBeenCalled();

		// Test pause/resume toggle
		isRunningSpy.mockReturnValue(false);
		isPausedSpy.mockReturnValue(true);
		component.handleKeyDownEventKey('p');
		expect(resumeSpy).toHaveBeenCalled();
	});

	describe('dialogs opened by the app', () => {
		it('should pause a running game when the new game dialog is shown', () => {
			component.game.state.set(STATES.run);

			component.showNewGame();

			expect(component.newgame().visible()).toBe(true);
			expect(component.game.isPaused()).toBe(true);
		});

		it('should pause a running game when the tutorial is shown', () => {
			component.game.state.set(STATES.run);

			component.showTutorial();

			expect(component.tutorial().visible()).toBe(true);
			expect(component.game.isPaused()).toBe(true);
		});

		it('should resume the game when the tutorial is completed', () => {
			component.game.state.set(STATES.run);
			component.showTutorial();

			component.completeTutorial();

			expect(component.tutorial().visible()).toBe(false);
			expect(component.game.isRunning()).toBe(true);
		});

		it('should not resume the previous game when a new one is started', () => {
			component.game.state.set(STATES.run);
			component.showNewGame();
			const resumeSpy = vi.spyOn(component.game, 'resume');
			vi.spyOn(component.game, 'start').mockImplementation(vi.fn());

			component.startGame({ layout: { id: 'l', name: 'l', category: 'c', mapping: [] }, buildMode: MODE_SOLVABLE, gameMode: GAME_MODE_STANDARD });

			expect(component.newgame().visible()).toBe(false);
			expect(resumeSpy).not.toHaveBeenCalled();
		});
	});

	it('should handle dialog exit with Escape key', () => {
		// Spy on dialog toggle methods
		const appDialog = component.appDialog();
		const appDialogSpy = vi.spyOn(appDialog, 'toggle');

		// Initialize the visible model to true
		appDialog.visible.set(true);

		// Test Escape key with the app dialog open
		const result = component.handleKeyDownDialogExit();
		expect(result).toBe(true);
		expect(appDialogSpy).toHaveBeenCalled();

		// Reset and test with no dialogs open and no game message
		appDialog.visible.set(false);
		component.game.message.set(undefined);
		const noDialogResult = component.handleKeyDownDialogExit();
		expect(noDialogResult).toBe(false);
	});

	it('should handle stone clicks', () => {
		const clickSpy = vi.spyOn(component.game, 'click');
		const soundPlaySpy = vi.spyOn(component.game.sound, 'play')
			.mockImplementation(vi.fn());
		const stone = new Stone(0, 0, 0, 0, 0);

		component.stoneClick(stone);
		expect(clickSpy).toHaveBeenCalledWith(stone);
		expect(soundPlaySpy).toHaveBeenCalled();
	});

	// stoneClick compares the tile count around the click, so the mocked click has to move it
	function announceOnMatch(messageID?: string): string {
		component.game.board.count.set(10);
		vi.spyOn(component.game, 'click').mockImplementation(() => {
			component.game.board.count.set(9);
			component.game.message.set(messageID ? { messageID } : undefined);
			return true;
		});
		component.stoneClick(new Stone(0, 0, 0, 0, 0));
		// the end message is announced by an effect, which needs a round of change detection
		fixture.detectChanges();
		vi.advanceTimersByTime(100);
		return component.announceText();
	}

	it('should announce how a match ended the game', () => {
		vi.useFakeTimers();
		try {
			expect(announceOnMatch('MSG_BEST')).toBe('ANNOUNCE_GAME_WON');
			expect(announceOnMatch('MSG_GOOD')).toBe('ANNOUNCE_GAME_WON');
			expect(announceOnMatch('MSG_FAIL')).toBe('ANNOUNCE_GAME_LOST');
			expect(announceOnMatch('MSG_CHALLENGE_WON')).toBe('MSG_CHALLENGE_WON');
			expect(announceOnMatch('MSG_CHALLENGE_LOST')).toBe('MSG_CHALLENGE_LOST');
			expect(announceOnMatch('MSG_TIME_UP')).toBe('MSG_TIME_UP');
			// an ordinary match reports what is left instead
			expect(announceOnMatch(undefined)).toBe('ANNOUNCE_MATCHED');
		} finally {
			vi.useRealTimers();
		}
	});

	it('should toggle game state when dialog state changes', () => {
		const pauseSpy = vi.spyOn(component.game, 'pause');
		const resumeSpy = vi.spyOn(component.game, 'resume');
		const isPausedSpy = vi.spyOn(component.game, 'isPaused').mockReturnValue(false);
		const saveSpy = vi.spyOn(appService.settings, 'save');

		// Test dialog opening
		component.toggleDialogState(true);
		expect(pauseSpy).toHaveBeenCalled();

		// Test dialog closing
		isPausedSpy.mockReturnValue(true);
		component.toggleDialogState(false);
		expect(saveSpy).toHaveBeenCalled();
		expect(resumeSpy).toHaveBeenCalled();
	});

	it('should handle message clicks', () => {
		const resumeSpy = vi.spyOn(component.game, 'resume');
		const resetSpy = vi.spyOn(component.game, 'reset');
		const isPausedSpy = vi.spyOn(component.game, 'isPaused').mockReturnValue(true);
		const showNewGameSpy = vi.spyOn(component, 'showNewGame');

		// Test when game is paused
		component.clickMessage();
		expect(resumeSpy).toHaveBeenCalled();

		// Test when game is not paused
		isPausedSpy.mockReturnValue(false);
		component.clickMessage();
		expect(resetSpy).toHaveBeenCalled();
		expect(showNewGameSpy).toHaveBeenCalled();
	});

	it('should start a new game', () => {
		const pauseSpy = vi.spyOn(component.game, 'pause');
		const showNewGameSpy = vi.spyOn(component, 'showNewGame');

		component.newGame();
		expect(pauseSpy).toHaveBeenCalled();
		expect(showNewGameSpy).toHaveBeenCalled();
	});

	it('leaves a finished game finished when the layout picker is opened and closed again', () => {
		component.game.state.set(STATES.idle);
		component.game.message.set({ messageID: 'MSG_BEST', playTime: 1000 });

		component.newGame();
		expect(component.game.isPaused()).toBe(false);

		// closing the picker without choosing a layout must not put the finished board back into play
		component.toggleDialogState(false);
		expect(component.game.isRunning()).toBe(false);
		expect(component.game.state()).toBe(STATES.idle);
		expect(component.game.message()?.messageID).toBe('MSG_BEST');
	});

	it('still pauses and resumes a running game around a dialog', () => {
		component.game.state.set(STATES.run);

		component.toggleDialogState(true);
		expect(component.game.isPaused()).toBe(true);

		component.toggleDialogState(false);
		expect(component.game.isRunning()).toBe(true);
	});

	it('should start game with provided data', () => {
		const resetSpy = vi.spyOn(component.game, 'reset');
		const startSpy = vi.spyOn(component.game, 'start');
		const visibleSetSpy = vi.spyOn(component.newgame().visible, 'set');

		const gameData = {
			layout: { id: 'test', name: 'Test Layout', category: 'Test', mapping: [] },
			buildMode: MODE_SOLVABLE as BUILD_MODE_ID,
			gameMode: GAME_MODE_EASY
		};

		component.startGame(gameData);
		expect(visibleSetSpy).toHaveBeenCalledWith(false);
		expect(resetSpy).toHaveBeenCalled();
		expect(startSpy).toHaveBeenCalledWith(gameData.layout, gameData.buildMode, gameData.gameMode);
	});

	it('keeps the chosen modes as a preference of its own', () => {
		component.startGame({
			layout: { id: 'test', name: 'Test Layout', category: 'Test', mapping: [[0, 0, 0], [0, 2, 0]] },
			buildMode: MODE_RANDOM as BUILD_MODE_ID,
			gameMode: GAME_MODE_EXPERT
		});

		expect(appService.settings.gameMode()).toBe(GAME_MODE_EXPERT);
		expect(appService.settings.buildMode()).toBe(MODE_RANDOM);

		// the modes used to be read back out of the saved game state, so dropping it reset the picker
		appService.storage.storeState(undefined);
		const restored = new Settings(appService.storage);
		restored.load();

		expect(restored.gameMode()).toBe(GAME_MODE_EXPERT);
		expect(restored.buildMode()).toBe(MODE_RANDOM);
	});

	describe('unplayable layout', () => {
		const unplayable = { layout: { id: 'bad', name: 'Bad', category: 'Test', mapping: [] }, buildMode: MODE_SOLVABLE as BUILD_MODE_ID, gameMode: GAME_MODE_STANDARD };

		it('tells the player instead of silently doing nothing', () => {
			component.startGame(unplayable);
			detectChanges();

			expect(component.game.state()).toBe(STATES.idle);
			expect(component.game.message()?.messageID).toBe('MSG_LAYOUT_UNPLAYABLE');
			const message = fixture.debugElement.query(By.css('app-game-message .overlay-message-message'));
			expect(message).toBeTruthy();
			expect(message.nativeElement.textContent).toContain('MSG_LAYOUT_UNPLAYABLE');
			expect(fixture.debugElement.query(By.css('app-game-start'))).toBeNull();
		});

		it('names the tile count that made the layout unplayable', () => {
			const translate = TestBed.inject(TranslateService);
			translate.setTranslation('en', { MSG_LAYOUT_UNPLAYABLE: 'not playable (tiles: {{count}})' });
			translate.use('en');

			component.startGame({ ...unplayable, layout: { ...unplayable.layout, mapping: [[0, 0, 0], [0, 2, 0], [0, 4, 0]] } });
			detectChanges();

			expect(component.game.message()?.messageParams).toEqual({ count: 3 });
			const message = fixture.debugElement.query(By.css('app-game-message .overlay-message-message'));
			expect(message.nativeElement.textContent).toContain('not playable (tiles: 3)');
		});

		it('returns to the layout picker when the message is dismissed', () => {
			component.startGame(unplayable);
			detectChanges();

			const showNewGameSpy = vi.spyOn(component, 'showNewGame');
			component.clickMessage();

			expect(showNewGameSpy).toHaveBeenCalled();
			expect(component.game.message()).toBeUndefined();
		});
	});

	describe('start screen', () => {
		it('shows on an empty layout without message and dialog and opens the layout picker', () => {
			component.game.state.set(STATES.idle);
			component.game.message.set(undefined);
			detectChanges();

			const startScreen = fixture.debugElement.query(By.css('app-game-start'));
			expect(startScreen).toBeTruthy();

			const showNewGameSpy = vi.spyOn(component, 'showNewGame');
			(startScreen.nativeElement.querySelector('.start-button') as HTMLElement).click();
			expect(showNewGameSpy).toHaveBeenCalled();
		});

		it('stays hidden while a message, a dialog or a game is shown', () => {
			component.game.state.set(STATES.idle);
			component.game.message.set({ messageID: 'MSG_CONTINUE_SAVE' });
			detectChanges();
			expect(fixture.debugElement.query(By.css('app-game-start'))).toBeNull();

			component.game.message.set(undefined);
			component.newgame().open();
			detectChanges();
			expect(fixture.debugElement.query(By.css('app-game-start'))).toBeNull();

			component.newgame().close();
			component.game.state.set(STATES.run);
			detectChanges();
			expect(fixture.debugElement.query(By.css('app-game-start'))).toBeNull();
		});
	});

	it('should toggle zen mode', () => {
		component.toggleZenMode();

		expect(component.zenMode()).toBe(true);

		component.toggleZenMode();

		expect(component.zenMode()).toBe(false);
	});

	it('should toggle zen mode with the z shortcut', () => {
		expect(component.handleKeyDownEventKey('z')).toBe(true);
		expect(component.zenMode()).toBe(true);

		expect(component.handleKeyDownEventKey('z')).toBe(true);
		expect(component.zenMode()).toBe(false);
	});

	it('should render the zen mode toggle in the bottom controls', () => {
		const zenToggleButton = fixture.debugElement.query(By.css('.ctrl-stats .menu button[title="ZEN_MODE"]'));

		expect(zenToggleButton).toBeTruthy();
	});

	it('should render control buttons in standard mode', () => {
		component.game.mode.set(GAME_MODE_STANDARD);
		detectChanges();

		const pauseButton = fixture.debugElement.query(By.css('.ctrl-game button:nth-child(1)'));
		const undoButton = fixture.debugElement.query(By.css('.ctrl-game button:nth-child(2)'));
		const hintButton = fixture.debugElement.query(By.css('.ctrl-game button:nth-child(3)'));
		const restartButton = fixture.debugElement.query(By.css('.ctrl-game button:nth-child(4)'));
		const noFifthButton = fixture.debugElement.query(By.css('.ctrl-game button:nth-child(5)'));

		expect(pauseButton).toBeTruthy();
		expect(undoButton).toBeTruthy();
		expect(hintButton).toBeTruthy();
		expect(restartButton).toBeTruthy();
		expect(noFifthButton).toBeFalsy();
	});

	it('should call game functions when control buttons in standard mode are clicked', () => {
		component.game.mode.set(GAME_MODE_STANDARD);
		detectChanges();

		const toggleSpy = vi.spyOn(component.game, 'toggle');
		const undoSpy = vi.spyOn(component, 'onUndo');
		const hintSpy = vi.spyOn(component, 'onHint');
		const newGameSpy = vi.spyOn(component, 'newGame');

		fixture.debugElement.query(By.css('.ctrl-game button:nth-child(1)')).nativeElement.click(); // pause
		fixture.debugElement.query(By.css('.ctrl-game button:nth-child(3)')).nativeElement.click(); // hint
		fixture.debugElement.query(By.css('.ctrl-game button:nth-child(4)')).nativeElement.click(); // restart

		expect(toggleSpy).toHaveBeenCalled();
		expect(hintSpy).toHaveBeenCalled();
		expect(newGameSpy).toHaveBeenCalled();

		overrideBoardWithUndo();
		fixture.detectChanges();

		fixture.debugElement.query(By.css('.ctrl-game button:nth-child(2)')).nativeElement.click(); // undo
		expect(undoSpy).toHaveBeenCalled();
	});

	it('should swap menu bars for zen controls when zen mode is enabled', () => {
		component.toggleZenMode();
		detectChanges();

		expect(fixture.debugElement.query(By.css('.controls-top'))).toBeFalsy();
		expect(fixture.debugElement.query(By.css('.controls-bottom'))).toBeFalsy();
		expect(fixture.debugElement.query(By.css('.zen-controls'))).toBeTruthy();
	});

	it('should call important actions from the zen controls', () => {
		component.game.mode.set(GAME_MODE_EASY);
		overrideBoardWithUndo();

		const toggleSpy = vi.spyOn(component.game, 'toggle');
		const hintSpy = vi.spyOn(component, 'onHint').mockImplementation(vi.fn());
		const backSpy = vi.spyOn(component, 'onUndo').mockImplementation(vi.fn());

		component.toggleZenMode();
		detectChanges();

		const zenActionButtons = fixture.debugElement.queryAll(By.css('.zen-controls .button'));
		zenActionButtons[0].nativeElement.click(); // pause
		zenActionButtons[1].nativeElement.click(); // undo
		zenActionButtons[2].nativeElement.click(); // hint
		zenActionButtons[3].nativeElement.click(); // exit zen

		expect(toggleSpy).toHaveBeenCalled();
		expect(backSpy).toHaveBeenCalled();
		expect(hintSpy).toHaveBeenCalled();
		expect(component.zenMode()).toBe(false);
	});

	it('should call important actions from the zen controls in standard mode', () => {
		component.game.mode.set(GAME_MODE_STANDARD);
		overrideBoardWithUndo();

		const toggleSpy = vi.spyOn(component.game, 'toggle');
		const hintSpy = vi.spyOn(component, 'onHint').mockImplementation(vi.fn());
		const backSpy = vi.spyOn(component, 'onUndo').mockImplementation(vi.fn());

		component.toggleZenMode();
		detectChanges();

		const zenButtons = fixture.debugElement.queryAll(By.css('.zen-controls .button'));
		expect(zenButtons).toHaveLength(4); // pause, undo, hint, exit

		zenButtons[0].nativeElement.click(); // pause
		zenButtons[1].nativeElement.click(); // undo
		zenButtons[2].nativeElement.click(); // hint
		zenButtons[3].nativeElement.click(); // exit zen

		expect(toggleSpy).toHaveBeenCalled();
		expect(backSpy).toHaveBeenCalled();
		expect(hintSpy).toHaveBeenCalled();
		expect(component.zenMode()).toBe(false);
	});

	it('should call important actions from the zen controls in expert mode', () => {
		component.game.mode.set(GAME_MODE_EXPERT);

		const toggleSpy = vi.spyOn(component.game, 'toggle');

		component.toggleZenMode();
		detectChanges();

		const zenButtons = fixture.debugElement.queryAll(By.css('.zen-controls .button'));
		expect(zenButtons).toHaveLength(2); // pause, exit only

		zenButtons[0].nativeElement.click(); // pause
		zenButtons[1].nativeElement.click(); // exit zen

		expect(toggleSpy).toHaveBeenCalled();
		expect(component.zenMode()).toBe(false);
	});

	it('should stay silent when the game refuses an undo, hint or shuffle', () => {
		vi.useFakeTimers();
		try {
			vi.spyOn(component.game, 'back').mockReturnValue(false);
			vi.spyOn(component.game, 'hint').mockReturnValue(false);
			vi.spyOn(component.game, 'shuffle').mockReturnValue(false);

			component.onUndo();
			component.onHint();
			component.onShuffle();
			vi.advanceTimersByTime(100);

			expect(component.announceText()).toBe('');
		} finally {
			vi.useRealTimers();
		}
	});

	it('should announce an undo that went through', () => {
		vi.useFakeTimers();
		try {
			vi.spyOn(component.game, 'back').mockReturnValue(true);

			component.onUndo();
			vi.advanceTimersByTime(100);

			expect(component.announceText()).toBe('ANNOUNCE_UNDO');
		} finally {
			vi.useRealTimers();
		}
	});

	it('should check fullscreen capability', () => {
		// Spy on the component's method
		const isFullscreenEnabledSpy = vi.spyOn(component, 'isFullscreenEnabled');

		// Test with fullscreen enabled
		isFullscreenEnabledSpy.mockReturnValue(true);
		expect(component.canFullscreen()).toBe(!environment.mobile);

		// Test with fullscreen disabled
		isFullscreenEnabledSpy.mockReturnValue(false);
		expect(component.canFullscreen()).toBe(false);
	});

	it('should handle fullscreen toggle', () => {
		// Spy on the component's methods
		const isFullscreenSpy = vi.spyOn(component, 'isFullscreen').mockReturnValue(true);
		const exitFullscreenSpy = vi.spyOn(component, 'exitFullscreen').mockImplementation(vi.fn());
		const requestFullscreenSpy = vi.spyOn(component, 'requestFullscreen').mockImplementation(vi.fn());

		// Test exit fullscreen when already in fullscreen mode
		component.enterFullScreen();
		expect(isFullscreenSpy).toHaveBeenCalled();
		expect(exitFullscreenSpy).toHaveBeenCalled();
		expect(requestFullscreenSpy).not.toHaveBeenCalled();

		// Test enter fullscreen when not in fullscreen mode
		isFullscreenSpy.mockReturnValue(false);
		component.enterFullScreen();
		expect(requestFullscreenSpy).toHaveBeenCalled();
	});

	it('should handle key event with Escape key', () => {
		const handleKeyDownDialogExitSpy = vi.spyOn(component, 'handleKeyDownDialogExit').mockReturnValue(true);
		const handleKeyDownEventKeySpy = vi.spyOn(component, 'handleKeyDownEventKey');

		// Create mock event
		const event = new KeyboardEvent('keydown', { key: 'Escape' });

		// Call method
		component.handleKeyDownEvent(event);

		// Verify dialog exit was checked
		expect(handleKeyDownDialogExitSpy).toHaveBeenCalled();
		expect(handleKeyDownEventKeySpy).not.toHaveBeenCalled();
	});

	it('should not let game shortcuts through while a dialog is open', () => {
		const handleKeyDownEventKeySpy = vi.spyOn(component, 'handleKeyDownEventKey');
		component.newgame().visible.set(true);

		for (const key of ['m', 't', 'u', 'p', ' ', 'n', 'g']) {
			component.handleKeyDownEvent(new KeyboardEvent('keydown', { key }));
		}

		expect(handleKeyDownEventKeySpy).not.toHaveBeenCalled();
	});

	it('should not open another dialog on top of an open one', () => {
		const settingsSpy = vi.spyOn(component.settings(), 'toggle');
		component.appDialog().visible.set(true);

		component.handleKeyDownEvent(new KeyboardEvent('keydown', { key: 's' }));

		expect(settingsSpy).not.toHaveBeenCalled();
	});

	it('should still close a dialog with the key that opened it', () => {
		const appDialogSpy = vi.spyOn(component.appDialog(), 'toggle');
		component.appDialog().visible.set(true);

		component.handleKeyDownEvent(new KeyboardEvent('keydown', { key: 'h' }));

		expect(appDialogSpy).toHaveBeenCalled();
	});

	it('should report an open dialog', () => {
		expect(component.isDialogVisible()).toBe(false);
		component.tutorial().visible.set(true);
		expect(component.isDialogVisible()).toBe(true);
		component.tutorial().visible.set(false);
		expect(component.isDialogVisible()).toBe(false);
	});

	it('should ignore key events from input elements', () => {
		const handleKeyDownEventKeySpy = vi.spyOn(component, 'handleKeyDownEventKey');

		// Create mock event with input target
		const mockTarget = document.createElement('input');
		const event = new KeyboardEvent('keydown', { key: 'a' });
		Object.defineProperty(event, 'target', { value: mockTarget });

		// Call method
		component.handleKeyDownEvent(event);

		// Verify key handler was not called
		expect(handleKeyDownEventKeySpy).not.toHaveBeenCalled();
	});

	it('should still handle shortcuts while a button keeps the focus', () => {
		const handleKeyDownEventKeySpy = vi.spyOn(component, 'handleKeyDownEventKey');
		const event = new KeyboardEvent('keydown', { key: 't' });
		Object.defineProperty(event, 'target', { value: document.createElement('button') });

		component.handleKeyDownEvent(event);

		expect(handleKeyDownEventKeySpy).toHaveBeenCalledWith('t');
	});

	it('should ignore keys a focused button handles natively', () => {
		const handleKeyDownEventKeySpy = vi.spyOn(component, 'handleKeyDownEventKey');

		for (const key of [' ', 'Space', 'Spacebar', 'Enter']) {
			const event = new KeyboardEvent('keydown', { key });
			Object.defineProperty(event, 'target', { value: document.createElement('button') });
			component.handleKeyDownEvent(event);
		}

		expect(handleKeyDownEventKeySpy).not.toHaveBeenCalled();
	});

	describe('plural announcements', () => {
		function announceHint(lang: string, translations: Record<string, string>, groups: number): string {
			const translate = TestBed.inject(TranslateService);
			translate.setTranslation(lang, translations);
			translate.use(lang);
			vi.spyOn(component.game, 'hint').mockReturnValue(true);
			component.game.board.hints.groups = Array.from({ length: groups }, (_, index) => ({ group: index, stones: [] }));
			vi.useFakeTimers();
			try {
				component.onHint();
				vi.advanceTimersByTime(50);
			} finally {
				vi.useRealTimers();
			}
			return component.announceText();
		}

		it('picks the singular form for one pair', () => {
			const text = announceHint('en', { ANNOUNCE_HINT_PAIRS: '{{count}} pairs', ANNOUNCE_HINT_PAIRS_ONE: '{{count}} pair' }, 1);
			expect(text).toBe('1 pair');
		});

		it('picks the plural form for several pairs', () => {
			const text = announceHint('en', { ANNOUNCE_HINT_PAIRS: '{{count}} pairs', ANNOUNCE_HINT_PAIRS_ONE: '{{count}} pair' }, 3);
			expect(text).toBe('3 pairs');
		});

		it('picks the few form in languages that have one', () => {
			const text = announceHint('ru', { ANNOUNCE_HINT_PAIRS: '{{count}} много', ANNOUNCE_HINT_PAIRS_ONE: '{{count}} одна', ANNOUNCE_HINT_PAIRS_FEW: '{{count}} несколько' }, 3);
			expect(text).toBe('3 несколько');
		});

		it('falls back to the base form when a variant is missing', () => {
			const text = announceHint('ja', { ANNOUNCE_HINT_PAIRS: '{{count}}組' }, 1);
			expect(text).toBe('1組');
		});
	});
});
