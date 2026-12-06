const { execSync } = require('child_process');

const commits = ['9fa1d27', '362ea10', 'a004ab9', '7366d51', 'e4d9990', 'eb63087', '0730868'];
const file = 'src/features/cv-review/CvReviewPanel.tsx';

for (const commit of commits) {
  try {
    const output = execSync(`git show ${commit}:${file} 2>/dev/null | wc -l`, { encoding: 'utf8', cwd: '/home/mosi/projects/LGA' });
    const lines = parseInt(output.trim());
    console.log(`${commit}: ${lines} lines`);
    if (lines > 5) {
      console.log(`\nFound: ${commit} with ${lines} lines`);
      const content = execSync(`git show ${commit}:${file}`, { encoding: 'utf8', cwd: '/home/mosi/projects/LGA' });
      require('fs').writeFileSync(file, content);
      console.log(`Restored ${file} from ${commit}`);
      break;
    }
  } catch (e) {
    console.log(`${commit}: not found or error`);
  }
}