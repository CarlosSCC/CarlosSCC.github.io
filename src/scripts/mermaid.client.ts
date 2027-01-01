const SOURCE_SELECTOR = 'pre.mermaid';

const blocks = Array.from(document.querySelectorAll<HTMLElement>(SOURCE_SELECTOR));

if (blocks.length > 0) {
  const sources = new Map(blocks.map((block) => [block, block.textContent ?? '']));
  let mermaidModule: Promise<(typeof import('mermaid'))['default']> | null = null;
  let queue: Promise<void> = Promise.resolve();
  let renderCount = 0;

  const loadMermaid = () => {
    mermaidModule ??= import('mermaid').then((module) => module.default);
    return mermaidModule;
  };

  const currentTheme = () =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

  const palette = (theme: 'light' | 'dark') =>
    theme === 'dark'
      ? {
          primaryColor: '#181915',
          primaryTextColor: '#f2efe5',
          primaryBorderColor: '#777b6d',
          lineColor: '#aaa79c',
          secondaryColor: '#17263a',
          tertiaryColor: '#11120f',
          background: '#181915',
          mainBkg: '#181915',
          nodeBorder: '#777b6d',
          clusterBkg: '#11120f',
          clusterBorder: '#55584e',
          edgeLabelBackground: '#11120f',
          textColor: '#f2efe5',
          titleColor: '#f2efe5',
        }
      : {
          primaryColor: '#fffdf8',
          primaryTextColor: '#191913',
          primaryBorderColor: '#77736a',
          lineColor: '#5b5a51',
          secondaryColor: '#e8f0fa',
          tertiaryColor: '#f7f4ec',
          background: '#fffdf8',
          mainBkg: '#fffdf8',
          nodeBorder: '#77736a',
          clusterBkg: '#f7f4ec',
          clusterBorder: '#a9a394',
          edgeLabelBackground: '#f7f4ec',
          textColor: '#191913',
          titleColor: '#191913',
        };

  const showError = (block: HTMLElement, error: unknown) => {
    block.textContent = sources.get(block) ?? '';
    block.dataset.rendered = 'error';
    const figure = block.closest('figure');
    let note = figure?.querySelector<HTMLElement>('.diagram-error');
    if (figure && !note) {
      note = document.createElement('span');
      note.className = 'diagram-error';
      note.textContent = 'Diagram rendering failed. The source is shown above.';
      figure.append(note);
    }
    console.error('Unable to render Mermaid diagram', error);
  };

  const render = async () => {
    const mermaid = await loadMermaid();
    const theme = currentTheme();

    const fontFamily = 'ui-sans-serif, system-ui, sans-serif';
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      suppressErrorRendering: true,
      theme: 'base',
      themeVariables: {
        ...palette(theme),
        fontFamily,
        fontSize: '14px',
      },
      fontFamily,
      flowchart: { useMaxWidth: true },
    });

    for (const block of blocks) {
      block.setAttribute('aria-busy', 'true');
      try {
        const id = `contextstudio-diagram-${++renderCount}`;
        const { svg } = await mermaid.render(id, sources.get(block) ?? '');
        block.innerHTML = svg;
        const renderedSvg = block.querySelector('svg');
        if (renderedSvg) {
          const caption = block
            .closest('figure')
            ?.querySelector('figcaption')
            ?.textContent?.trim();
          renderedSvg.setAttribute('role', 'img');
          renderedSvg.setAttribute('aria-label', caption || 'Architecture diagram');
        }
        block.dataset.rendered = 'true';
        block.closest('figure')?.querySelector('.diagram-error')?.remove();
      } catch (error) {
        showError(block, error);
      } finally {
        block.removeAttribute('aria-busy');
      }
    }
  };

  const schedule = () => {
    queue = queue.then(render, render);
  };

  schedule();
  window.addEventListener('themechange', schedule);
  window
    .matchMedia('(prefers-color-scheme: dark)')
    .addEventListener('change', () => {
      try {
        if (localStorage.getItem('theme') === null) schedule();
      } catch {
        schedule();
      }
    });
}
