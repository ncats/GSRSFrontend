import {
  ChangeDetectorRef,
  Component,
  OnInit,
  Input,
  Output,
  EventEmitter,
  PLATFORM_ID,
  Inject,
  OnDestroy,
  ViewChild,
  ElementRef, AfterViewInit, HostListener
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { EditorImplementation } from './structure-editor-implementation.model';
import { environment } from '../../../environments/environment';
import { StructureService } from '@gsrs-core/structure';
import { LoadingService } from '@gsrs-core/loading';
import { take } from 'rxjs/operators';
import { ConfigService } from '@gsrs-core/config';
import { SubstanceFormService } from '@gsrs-core/substance-form/substance-form.service';
import { MolvecModalComponent } from './molvec-modal/molvec-modal/molvec-modal.component';
import { MatDialog } from '@angular/material/dialog';
import { OverlayContainer } from '@angular/cdk/overlay';
import { JSDraw, Ketcher } from './structure.editor.model';
import { Subscription } from 'rxjs';
import { DragDropPasteDirective } from '@gsrs-core/substance-form/structure/drag-drop-paste.component';
import { JsdrawWrapperComponent } from './jsdraw-wrapper/jsdraw-wrapper.component';
import { KetcherWrapperComponent } from './ketcher-wrapper/ketcher-wrapper.component';
import { MatButtonModule } from '@angular/material/button';
import { MatMenuModule } from '@angular/material/menu';
import { MatIconModule } from '@angular/material/icon';

export type StructureEditorName = 'jsdraw' | 'ketcher';

export function resolveStructureEditorPreference(
  preference: string | null,
  defaultEditor: string,
  enableJSDraw: boolean,
  enableKetcher: boolean,
): StructureEditorName {
  if (!enableKetcher) {
    return 'jsdraw';
  }
  if (!enableJSDraw) {
    return 'ketcher';
  }
  if (preference === 'jsdraw' || preference === 'ketcher') {
    return preference;
  }
  return defaultEditor === 'jsdraw' ? 'jsdraw' : 'ketcher';
}

@Component({
    selector: 'app-structure-editor',
    templateUrl: './structure-editor.component.html',
    styleUrls: ['./structure-editor.component.scss'],
    standalone: true,
    imports: [
      CommonModule,
      DragDropPasteDirective,
      JsdrawWrapperComponent,
      KetcherWrapperComponent,
      MatButtonModule,
      MatMenuModule,
      MatIconModule
    ]
})
export class StructureEditorComponent implements OnInit, AfterViewInit, OnDestroy {
  editor: EditorImplementation;
  @Output() editorOnLoad = new EventEmitter<EditorImplementation>();
  @Output() loadedMolfile = new EventEmitter<string>();
  @Output() editorSwitched = new EventEmitter<string>();

  private ketcher: Ketcher;
  private jsdraw: JSDraw;
  ketcherLoaded = false;
  jsdrawLoaded = false;
  structureEditor: string;
  anchorElement: HTMLAnchorElement;
  smiles: string;
  mol: string;
  height = 0;
  width = 0;
  canvasToggle = true;
  canvasMessage = '';
  tempClass = "";
  enableJSDraw = true;
  enableKetcher = true;
  ketcherWindowActive = false;
  firstload = true;
  calledFromComponent: string;
  disclaimerMessage: string;
  pageKetcherIsOpen: string;
  private overlayContainer: HTMLElement;
  private reloadKetcherSubscription: Subscription;

  @ViewChild('structure_canvas', { static: false }) myCanvas: ElementRef;
  public context: CanvasRenderingContext2D;
  public canvasCopy: HTMLCanvasElement;
  public substanceFormService: SubstanceFormService;
  private jsdrawScriptUrls = [
    `${environment.baseHref || ''}assets/dojo/dojo.js`,
    `${environment.baseHref || ''}assets/jsdraw/Scilligence.JSDraw2.Pro.js`,
    `${environment.baseHref || ''}assets/jsdraw/Scilligence.JSDraw2.Resources.js`,
    `${environment.baseHref || ''}assets/jsdraw/JSDraw.extensions.js`

  ];
  private ketcherUrls = [
    `${environment.baseHref || ''}assets/ketcher/static/js/main.e47c48ad.js`,
    // Ketcher's lazy chunks resolve page-relative, so preload them all from the assets path
    `${environment.baseHref || ''}assets/ketcher/static/js/127.aa15387f.chunk.js`,
    `${environment.baseHref || ''}assets/ketcher/static/js/609.d5254829.chunk.js`,
    `${environment.baseHref || ''}assets/ketcher/static/js/114.cd66d630.chunk.js`,
  ];

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object,
    private structureService: StructureService,
    private loadingService: LoadingService,
    private configService: ConfigService,
    private dialog: MatDialog,
    private overlayContainerService: OverlayContainer,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnDestroy(): void {
    window.removeEventListener('drop', this.preventDrag);
    window.removeEventListener('dragover', this.preventDrag);
    window.removeEventListener('paste', this.checkPaste);
    window.removeEventListener('paste', this.checkImagePaste, true);
    (<HTMLCanvasElement>this.myCanvas.nativeElement).removeEventListener('click', this.listener);

    if (this.reloadKetcherSubscription) {
      this.reloadKetcherSubscription.unsubscribe();
    }

    this.destroyExistingKetcherInstance();

    this.structureService.updatePageKetcherIsOpen('');
    this.structureService.updateReloadKetcher(true);
  }

  destroyExistingKetcherInstance(): boolean {
    this.structureService.updatePageKetcherIsOpen('');

    window.removeEventListener('drop', this.preventDrag);
    window.removeEventListener('dragover', this.preventDrag);
    window.removeEventListener('paste', this.checkPaste);
    window.removeEventListener('paste', this.checkImagePaste, true);
    // Delete existing Ketcher instance
    delete this.ketcher;
    delete window['ketcher'];

    let parentElement = document.getElementById('ketcherwrapper');
    let childElement = document.getElementById('root');

    // Check if both elements exist
    if (parentElement && childElement) {
      // Check if parentElement has any child notes, then remove
      if (parentElement.childNodes.length > 0) {
        // Remove the child element from the parent element
        parentElement.removeChild(childElement);
      }

      // IMPORTANT: NEED TO DELETE <div id="root"> if it exists
      // Otherwise the Ketcher will not launch in the next Editor
      if (childElement) {
        childElement.remove();
      }
    }

    return true;

  }

  ngAfterViewInit(): void {
    this.context = (<HTMLCanvasElement>this.myCanvas.nativeElement).getContext('2d');
    this.canvasCopy = <HTMLCanvasElement>this.myCanvas.nativeElement;
    const test = (<HTMLCanvasElement>this.myCanvas.nativeElement);
    if (test) {
      // test.addEventListener('click', this.click);
    }

    // Angular guarantees this component's view and child views (including
    // ncats-ketcher-wrapper's #root) are attached by this point, so it's safe here
    // (unlike ngOnInit, where reloadKetcher$ can replay synchronously before #root exists).
    this.reloadKetcherSubscription = this.structureService.reloadKetcher$.subscribe((reloadKetcher) => {
      if (reloadKetcher === true) {
        this.createDivRootElement();
      }
    });

    // Reveal/initialize Ketcher on its own instead of waiting for jsDrawOnLoad().
    
    if (this.firstload && this.structureEditor === 'ketcher') {
      this.showKetcherRoot();
      this.waitForKetcherFirstLoad();
      this.firstload = false;
    }
  }

  @Input() setMolecule(structure: any) {
    // Use the editor wrapper so Ketcher isotope handling is applied consistently.
    if (this.editor) {
      this.editor.setMolecule(structure);
    }
  }

  @Input()
  set calledFrom(calledFromComp: any) {
    this.calledFromComponent = calledFromComp;
  }

  @Input()
  set disclaimer(disclaimerMess: any) {
    this.disclaimerMessage = disclaimerMess;
  }

  listener = () => {
    var elmR = document.getElementById("root");
    if (this.structureEditor === "ketcher") {
      if (elmR && elmR.querySelector(":focus-within")) {
        this.ketcherWindowActive = true;
        if (this.enableJSDraw) {
          this.getSketcher().activated = true;
        }
      } else {
        this.ketcherWindowActive = false;
        if (this.enableJSDraw) {
          this.getSketcher().activated = false;
        }
      }
    }
  }

  private preventDrag = (event: DragEvent) => {
    event.preventDefault();
  }

  // override JSDraw for Molvec paste event. Using the JSDraw menu copy function seems to ignore this at first
  checkPaste = (event: ClipboardEvent) => {
    if ((this.jsdraw || this.ketcher) && (this.ketcherWindowActive || (this.enableJSDraw && this.getSketcher().activated))) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      this.catchPaste(event);
    }
  }

  // Capture phase runs before Ketcher's own paste listener, which otherwise tries to load the image paste and shows a convert error
  checkImagePaste = (event: ClipboardEvent) => {
    const items = event.clipboardData ? Array.from(event.clipboardData.items) : [];
    if (items.some(item => item.type.indexOf('image') !== -1)) {
      this.checkPaste(event);
    }
  }

  // when a dialog is opened / z-index changes occur, the editor loses it's reference this resets it when it's focused
  // there is probably a better way of doing this by applying something to all dialog close events. you must first set it to 0 to take
  click = (event: Event) => {
    this.tempClass = 'high';
    setTimeout(() => {
      this.tempClass = 'higher';
    }, 10);
  }

  ngOnInit() {
    this.structureService.pageKetcherIsOpen$.subscribe((pageKetcherIsOpen) => {
      if (pageKetcherIsOpen) {
        this.pageKetcherIsOpen = pageKetcherIsOpen;
      }
    });

    // Ketcher can have only one instance for the entire GSRS website. We can not have two Ketcher editor instances on same page.
    // We have to destroy the existing Ketcher which is already open, then create a new instance Ketcher.
    // if global variable window['ketcher'] is not null, destory it first before launching a new Ketcher editor
    if (window['ketcher']) {
      this.destroyExistingKetcherInstance();
    }

    window.addEventListener('click', this.listener);
    this.overlayContainer = this.overlayContainerService.getContainerElement();
    if (isPlatformBrowser(this.platformId)) {

      window.addEventListener('dragover', this.preventDrag);
      window.addEventListener('drop', this.preventDrag);
      window.addEventListener('paste', this.checkPaste);
      window.addEventListener('paste', this.checkImagePaste, true);

      // if JSDraw is NOT Enable or is disable
      if (this.configService && this.configService.configData && this.configService.configData.disableJSDraw) {
        this.enableJSDraw = false;
      } else if (this.configService && this.configService.configData && this.configService.configData.disableKetcher) {
        this.enableKetcher = !this.configService.configData.disableKetcher;
      }

      this.structureEditor = resolveStructureEditorPreference(
        sessionStorage.getItem('gsrsStructureEditor'),
        environment.structureEditor,
        this.enableJSDraw,
        this.enableKetcher,
      );
      this.editorSwitched.emit(this.structureEditor);

      if (!window['JSDraw'] && this.enableJSDraw) {

        // this is extremely hacky but no way around it

        const defaultDocumentWriteFunction = document.write;

        document.write = (content) => {
          if (content === '<style type="text/css">input._scil_dropdown::-ms-clear {display: none;}</style>') {
            const styleElement = document.createElement('style');
            styleElement.innerHTML = 'input._scil_dropdown::-ms-clear {display: none;}';
            document.getElementsByTagName('head')[0].appendChild(styleElement);
          } else {
            defaultDocumentWriteFunction(content);
          }
        };

        for (let i = 0; i < this.jsdrawScriptUrls.length; i++) {
          const node = document.createElement('script');
          node.src = this.jsdrawScriptUrls[i];
          node.type = 'text/javascript';
          node.async = false;
          document.getElementsByTagName('head')[0].appendChild(node);
        }
      }


      for (let i = 0; i < this.ketcherUrls.length; i++) {
        const node = document.createElement('script');
        node.src = this.ketcherUrls[i];
        node.type = 'text/javascript';
        node.async = false;
        document.getElementsByTagName('head')[0].appendChild(node);
      }

      const node2 = document.createElement('link');
      node2.href = `${environment.baseHref || ''}assets/ketcher/static/css/main.96b87be0.css`;
      node2.rel = "stylesheet";
      document.getElementsByTagName('head')[0].appendChild(node2);
    }

    // get value for paramerter imageUrl
    /*let imageUrl = this.activatedRoute.snapshot.queryParams['url'] || null;
    if (imageUrl) {
      this.createImage(imageUrl);
    }
    */  
   
  }

  private getKetcherRootEl(): HTMLElement | null {
    return document.getElementById('root');
  }

  private showKetcherRoot(): void {
    const el = this.getKetcherRootEl();
    if (el) {
      el.style.display = '';
    }
  }

  private hideKetcherRoot(): void {
    const el = this.getKetcherRootEl();
    if (el) {
      el.style.display = 'none';
    }
  }

  createDivRootElement() {
    if (this.structureEditor === "ketcher") {
      let parentElement = document.getElementById('ketcherwrapper');
      let childElement = document.getElementById('root');
      if (parentElement) {
        if (!childElement) {
          const divElement = document.createElement("div");
          divElement.setAttribute("id", "root");

          divElement.style.height = '618px';
          divElement.style.clear = 'both';
          divElement.style.display = 'none';
          divElement.style.padding = '10px';

          // append child to parent
          parentElement.appendChild(divElement);

          window.addEventListener('click', this.listener);
          this.overlayContainer = this.overlayContainerService.getContainerElement();
          this.editorSwitched.emit(this.structureEditor);

          this.ketcherReload();

        }
      }
    }
  }

  ketcherReload() {
    this.firstload = true;

    window.addEventListener('dragover', this.preventDrag);
    window.addEventListener('drop', this.preventDrag);
    window.addEventListener('paste', this.checkPaste);
    window.addEventListener('paste', this.checkImagePaste, true);
    this.overlayContainer = this.overlayContainerService.getContainerElement();
    if (isPlatformBrowser(this.platformId)) {

      if (this.configService && this.configService.configData && this.configService.configData.disableJSDraw) {
        this.enableJSDraw = false;
      } else if (this.configService && this.configService.configData && this.configService.configData.disableKetcher) {
        this.enableKetcher = !this.configService.configData.disableKetcher;
      }

      this.structureEditor = resolveStructureEditorPreference(
        sessionStorage.getItem('gsrsStructureEditor'),
        environment.structureEditor,
        this.enableJSDraw,
        this.enableKetcher,
      );
      this.editorSwitched.emit(this.structureEditor);

      for (let i = 0; i < this.ketcherUrls.length; i++) {
        const node = document.createElement('script');
        node.src = this.ketcherUrls[i];
        node.type = 'text/javascript';
        node.async = false;
        document.getElementsByTagName('head')[0].appendChild(node);
      }

      const node2 = document.createElement('link');
      node2.href = `${environment.baseHref || ''}assets/ketcher/static/css/main.96b87be0.css`;
      node2.rel = "stylesheet";
      document.getElementsByTagName('head')[0].appendChild(node2);


      const sketcher = this.getSketcher();
      if (sketcher) {
        sketcher.activated = this.structureEditor === 'jsdraw';
      }

      sessionStorage.setItem('gsrsStructureEditor', this.structureEditor);
      if (!this.ketcherLoaded) {
        this.ketcher = window['ketcher'];
        this.ketcherLoaded = true;

      }

      if (this.firstload && this.structureEditor === 'ketcher') {
        this.showKetcherRoot();
        this.waitForKetcherFirstLoad();
        this.firstload = false;

      } else if (this.firstload) {
        this.firstload = false;
      }

    }
  }

  ketcherOnLoad(ketcher: any): void {
    // now unused due to async issues with jsdraw
  }

  getSketcher() {
    var skt;
    if (window['JSDraw2']) {
      for (var k in window['JSDraw2'].Editor._allitems) {
        skt = window['JSDraw2'].Editor._allitems[k];
      }
    }

    return skt;
  }

  private afterEditorIsVisible(callback: () => void): void {
    // Two frames so Ketcher 3.x measures its un-hidden canvas before loading, otherwise the structure lands top-left
    window.requestAnimationFrame(() => window.requestAnimationFrame(callback));
  }

  toggleEditor() {
    if (this.structureEditor === 'ketcher') {
      this.editor.getMolfile().pipe(take(1)).subscribe(Response => {
        this.structureEditor = 'jsdraw';
        this.editor = new EditorImplementation(null, this.jsdraw);

        // Use the normalized molfile for JSDraw display.
        this.structureService.interpretStructure(Response).subscribe(resp => {
          this.editorSwitched.emit(this.structureEditor);
          sessionStorage.setItem('gsrsStructureEditor', 'jsdraw');
          this.hideKetcherRoot();

          this.afterEditorIsVisible(() => {
            this.editor.setMolecule(resp.structure.molfile);
            this.getSketcher().activated = true;
            this.editorOnLoad.emit(this.editor);
          });
        });
      });
    } else {
      this.getSketcher().activated = false;

      sessionStorage.setItem('gsrsStructureEditor', 'ketcher');
      if (!this.ketcherLoaded) {
        this.ketcher = window['ketcher'];
        this.ketcherLoaded = true;
      }

      this.editor.getMolfile().pipe(take(1)).subscribe(Response => {
        this.structureEditor = 'ketcher';
        this.editor = new EditorImplementation(this.ketcher);

        this.editorSwitched.emit(this.structureEditor);
        sessionStorage.setItem('gsrsStructureEditor', 'ketcher');
        this.showKetcherRoot();

        this.afterEditorIsVisible(() => {
          this.editor.setMolecule(Response);
          this.editorOnLoad.emit(this.editor);
        });
      });
    }
  }

  jsDrawOnLoad(jsdraw: JSDraw): void {
    this.jsdraw = jsdraw;
    this.jsdrawLoaded = true;
    //  this.editor = new EditorImplementation(this.ketcher, this.jsdraw, 'jsdraw');
    this.editor = new EditorImplementation(null, this.jsdraw);
    this.editorOnLoad.emit(this.editor);
    this.editorSwitched.emit(this.structureEditor);

    if (this.firstload && this.structureEditor === 'ketcher') {
      this.showKetcherRoot();
      this.waitForKetcherFirstLoad();
      this.firstload = false;

    } else if (this.firstload) {
      // Keep JSDraw as the preferred editor for this session.
      if (this.enableJSDraw) {
        sessionStorage.setItem('gsrsStructureEditor', 'jsdraw');
      }
      this.firstload = false;
    }

  }

  async waitForKetcherFirstLoad(): Promise<void> {
    // Update global variable to let other instance know
    if (this.pageKetcherIsOpen !== this.calledFromComponent) {
      this.structureService.updatePageKetcherIsOpen(this.calledFromComponent);
    }

    await this.executeOnceNotNullOrUndefined(() => window['ketcher'], (obj) => {
      setTimeout(() => {
        this.ketcher = window['ketcher'];
        this.ketcherLoaded = true;
        this.showKetcherRoot();
        this.editor = new EditorImplementation(this.ketcher);
        this.editorOnLoad.emit(this.editor);
        this.editorSwitched.emit(this.structureEditor);

        /*  this.ketcher.editor.subscribe('change',  operations => { 
            this.ketcher.getMolfile().then(result => {
              this.getSketcher().setFile(result, "mol");	
            })
            if(!(operations.length == 1 && operations[0].operation == 'Load canvas')){
            }
            
            
         });*/
        if (this.enableJSDraw) {
          this.ketcher.editor.event.change.handlers.push({
            f: (c: Array<{ operation: string }>) => {
              const isLoadCanvas = Array.isArray(c) &&
                c.some((op: { operation: string }) => op.operation === 'Load canvas');
              // Mirror user edits to the JSDraw sidebar after isotope handling.
              if (!isLoadCanvas && this.editor) {
                this.editor.getMolfile().pipe(take(1)).subscribe((result: string) => {
                  const jsdraw = this.getSketcher();
                  if (jsdraw) {
 jsdraw.setFile(result, 'mol'); 
}
                });
              }
            }
          });
        }
      }, 150);

    });
  }

  executeOnceNotNullOrUndefined<T>(objProvider: () => T | null | undefined, callback: (obj: T) => void, interval: number = 100): void {
    const intervalId = setInterval(() => {
      const obj = objProvider();
      if (obj !== null && obj !== undefined) {
        clearInterval(intervalId);
        callback(obj);
      } else {
      }
    }, interval);
  }

  waitForNonNull(variable: () => any): Promise<void> {
    return new Promise((resolve) => {
      const interval = setInterval(() => {
        if (variable() && variable() !== null) {
          clearInterval(interval);
          resolve();
        }
      }, 100);
    });
  }

  get _jsdrawScriptUrls(): Array<string> {
    return this.jsdrawScriptUrls;
  }

  onDropHandler(object: any): void {
    //rule out tiny icons / images accidentally being dragged from jsdraw UI
    if (object.backup.size < 700) {
      this.canvasMessage = 'The selected file is too small to be read (<700 bytes)';
    }
    if (object.invalidFlag) {
      this.canvasMessage = 'The selected file could not be read';
    } else {
      const img = object.event.target.result;
      this.createImage(img);
    }
  }

  sendToMolvec(img: string) {
    this.canvasMessage = '';
    this.loadingService.setLoading(true);
    this.structureService.molvec(img).subscribe(response => {
      const mol = response.molfile;
      if (this.ketcher && this.structureEditor === 'ketcher') {
        this.ketcher.setMolecule(mol);
        setTimeout(() => {
          this.editor.setMolecule(mol);
        }, 100);
        this.loadedMolfile.emit(mol);

        this.loadingService.setLoading(false);
        this.structureService.molvec(img).subscribe(resp => {
          setTimeout(() => {
            this.editor.setMolecule(resp.molfile);
            this.ketcher.setMolecule(mol);
          }, 100);
        }, error => {
          this.canvasMessage = 'Structure not detectable';
          this.loadingService.setLoading(false);
          this.cdr.markForCheck();
        });

      } else {
        this.jsdraw.setMolfile(mol);
        this.loadingService.setLoading(false);
        this.loadedMolfile.emit(mol);

      }

    }, error => {
      this.canvasMessage = 'Structure not detectable';
      this.loadingService.setLoading(false);
      this.cdr.markForCheck();
    });
  }

  createImage(url: string): void {
    const img = new Image();
    img.onload = () => {
      // Encode on a canvas sized to this image so the result never depends on change detection timing
      const encodeCanvas = document.createElement('canvas');
      encodeCanvas.width = img.width;
      encodeCanvas.height = img.height;
      const encodeContext = encodeCanvas.getContext('2d');
      // White background so transparent pixels don't turn black when compressed to JPEG
      encodeContext.fillStyle = '#ffffff';
      encodeContext.fillRect(0, 0, img.width, img.height);
      encodeContext.drawImage(img, 0, 0, img.width, img.height);
      let dataUrl = encodeCanvas.toDataURL();
      // compress data url to below molvec max
      if (dataUrl.length > 100000) {
        dataUrl = encodeCanvas.toDataURL('image/jpeg', 100000 / dataUrl.length);
      }
      this.drawPreview(img);
      this.sendToMolvec(dataUrl);
    };
    img.src = url;
  }

  // Preview canvas is sized directly here, not via template binding, so OnPush hosts can't leave it stale
  private drawPreview(img: HTMLImageElement): void {
    let previewWidth = img.width;
    let previewHeight = img.height;
    while ((previewHeight > 700) || (previewWidth > 900)) {
      previewHeight = previewHeight * .9;
      previewWidth = previewWidth * .9;
    }
    this.canvasToggle = true;
    this.width = previewWidth;
    this.height = previewHeight;
    this.canvasCopy.width = previewWidth;
    this.canvasCopy.height = previewHeight;
    this.context.drawImage(img, 0, 0, previewWidth, previewHeight);
    this.cdr.markForCheck();
  }

  catchPaste(event: ClipboardEvent): void {
    let canPaste = true;
    if (this.calledFromComponent && this.pageKetcherIsOpen) {
      if (this.calledFromComponent !== this.pageKetcherIsOpen) {
        canPaste = false;
      }
    }

    if (canPaste) {
      const send: any = {};
      let valid = false;
      const items = event.clipboardData.items;
      for (let i = 0; i < items.length; i++) {
        const blob = items[i].getAsFile();
        if (items[i].type.indexOf('image') !== -1) {
          event.preventDefault();
          event.stopPropagation();
          this.canvasMessage = '';
          valid = true;
          send.type = 'image';
          const reader = new FileReader();
          send.file = blob;
          reader.readAsDataURL(blob);
          const that = this;
          reader.onloadend = () => {
            setTimeout(() => {
              const img = reader.result.toString();
              that.createImage(img);
            });
          };
        } else if (items[i].type === 'text/plain') {
          const text = event.clipboardData.getData('text/plain');
          if (text.indexOf('<div') === -1) {
            event.preventDefault();
            event.stopPropagation();
            this.canvasMessage = '';
            this.loadingService.setLoading(true);
            this.structureService.interpretStructure(text).subscribe(response => {

              if (response.structure && response.structure.molfile) {

                this.editor.setMolecule(response.structure.molfile);

                this.loadedMolfile.emit(response.structure.molfile);

                if (response.structure.smiles === '') {
                  this.canvasMessage = 'empty or invalid structure pasted';
                }
              } else {
                this.canvasMessage = 'Structure text not recognized';
              }
              this.loadingService.setLoading(false);

            }, error => {
              this.loadingService.setLoading(false);
              this.canvasMessage = 'empty or invalid structure pasted';
            });
          }
        }
      }
    } // if canPaste
  }

  cleanStructure() {
    let molfile = '';
    this.editor.getMolfile().subscribe(response => {
      molfile = response;
      if (molfile != null && molfile !== '') {
        this.structureService.interpretStructure(molfile).pipe(take(1)).subscribe(response => {
          if (response && response.structure && response.structure.smiles) {
            this.cleanStructureSmiles(response.structure.smiles);
          }
        });
      }
    });
  }

  cleanStructureSmiles(smiles: string) {
    if (smiles != null && smiles !== '') {
      this.structureService.interpretStructure(smiles).pipe(take(1)).subscribe(response => {
        if (response && response.structure && response.structure.molfile) {
          this.editor.setMolecule(response.structure.molfile);
        }
      });
    }
  }

  standardize(standard: string): void {
    this.loadingService.setLoading(true);
    let mol = '';
    this.editor.getMolfile().pipe(take(1)).subscribe(response => {
      mol = response;
      this.structureService.interpretStructure(mol, '', standard).pipe(take(1)).subscribe((response: any) => {
        if (response && response.structure && response.structure.molfile) {
          this.editor.setMolecule(response.structure.molfile);
        }
        this.loadingService.setLoading(false);
      }, () => {
 this.loadingService.setLoading(false); 
});
    });
  }

  openMolvecImportDialog(): void {
    const dialogRef = this.dialog.open(MolvecModalComponent, {
      height: 'auto',
      width: '650px',
      data: {}
    });
    this.overlayContainer.style.zIndex = '1002';

    dialogRef.afterClosed().subscribe((response?: any) => {
      this.overlayContainer.style.zIndex = null;
      if (response != null) {
        if (response.type = "img") {
          this.createImage(response.file);
        }
        if (response.type = "text") {
          this.structureService.interpretStructure(response.file).subscribe(response => {
            if (response.structure && response.structure.molfile) {
              this.ketcher.setMolecule(response.structure.molfile);
              this.loadedMolfile.emit(response.structure.molfile);
            }
          });
        }
      }
    }, () => { });
  }

}
