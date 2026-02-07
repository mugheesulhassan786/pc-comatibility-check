const fs = require('fs');
const path = require('path');

// Function to load JSON data from a file
function loadJsonData(filename) {
    try {
        const filePath = path.join(__dirname, '..', 'data', filename);
        const data = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        console.error(`Error loading ${filename}:`, error);
        return [];
    }
}

// Load all component data
function loadAllComponents() {
    const components = {
        cpu: loadJsonData('cpu.json'),
        motherboard: loadJsonData('motherboard.json'),
        gpu: loadJsonData('video-card.json'),
        ram: loadJsonData('memory.json'),
        case: loadJsonData('case.json'),
        psu: loadJsonData('power-supply.json'),
        storage: loadJsonData('internal-hard-drive.json'),
        cooler: loadJsonData('cpu-cooler.json')
    };
    
    // Log the number of components loaded for each category
    Object.keys(components).forEach(category => {
        console.log(`Loaded ${components[category].length} ${category} components`);
    });
    
    return components;
}

module.exports = { loadAllComponents };
