// =================================================================
// 0. GAME STATE AND CARD DATA STRUCTURES
// =================================================================

class Card {
    constructor(name, type, sp_value, karma_impact = 0) {
        this.name = name;
        this.type = type; // 'Soul', 'Demon', or 'Angel'
        this.sp_value = sp_value; // Base Soul Power value
        this.karma_impact = karma_impact; // Change to Karma upon playing
        this.is_selected = false;
    }
    toString() {
        return `${this.name} (${this.sp_value} S.P.)`;
    }
}

function createStartingDeck() {
    let deck = [];
    // 15 Lesser Souls (+10 S.P.)
    for (let i = 0; i < 15; i++) {
        deck.push(new Card("Lesser Soul", 'Soul', 10, 0));
    }
    // 5 Minor Souls (+20 S.P.)
    for (let i = 0; i < 5; i++) {
        deck.push(new Card("Minor Soul", 'Soul', 20, 0));
    }
    // Starting Demons
    deck.push(new Card("Mammon", 'Demon', 0, -2)); 
    deck.push(new Card("Asmodeus", 'Demon', 0, -2));
    // Starting Angel
    deck.push(new Card("Seraphic Shield", 'Angel', 0, 1));
    return deck;
}

// Global Game State
const GameState = {
    deck: createStartingDeck(),
    hand: [],
    discard_pile: [],
    current_sp: 0,
    sp_goal: 500, // Goal for the current Act
    karma_score: 0, // Karma starts at neutral
    hands_left: 4,
    discards_left: 3,
    currency: 100,
    max_hand_size: 8, 
    // This array tracks PERMANENT buffs/debuffs from deals (e.g., "Max Hand Size -1")
    permanent_effects: [], 
};


// =================================================================
// 1. ASPECT/DEMON/ANGEL LOGIC (The Deal System)
// =================================================================
// These objects define the special effects when played.

const ASPECT_LOGIC = {
    'Mammon': {
        type: 'Demon',
        name: 'Mammon (Greed)',
        // Multiplier: 2x per Soul card played.
        getMultiplier: (hand, base_mult) => {
            const soulCount = hand.filter(c => c.type === 'Soul').length;
            return base_mult * (1 + (soulCount * 2)); 
        },
        // Penalty: Lose currency immediately.
        penalty: () => {
            GameState.currency -= 20;
            console.log("Mammon's Price: Lost 20 currency.");
            alert("Mammon demands payment: Lost 20 currency!");
        }
    },
    'Asmodeus': {
        type: 'Demon',
        name: 'Asmodeus (Lust)',
        getMultiplier: (hand, base_mult) => base_mult * 3, // Simple 3x multiplier
        // Penalty: Must destroy a random card in the discard pile.
        penalty: () => {
            if (GameState.discard_pile.length > 0) {
                const destroyed = GameState.discard_pile.pop(); // Remove from discard
                console.log(`Asmodeus's Toll: Destroyed ${destroyed.name} from discard.`);
                alert(`Asmodeus's Toll: Destroyed ${destroyed.name} from the discard pile.`);
            }
        }
    },
    'Seraphic Shield': {
        type: 'Angel',
        name: 'Seraphic Shield',
        getMultiplier: (hand, base_mult) => base_mult,
        // Utility: Gain an extra hand for this round.
        utility: (hand) => {
            GameState.hands_left += 1;
            console.log("Seraphic Shield grants an extra Hand.");
            alert("Seraphic Shield: You gained +1 Hand Left this round.");
        }
    }
};


// =================================================================
// 2. SHUFFLING AND DRAWING MECHANICS
// =================================================================

/** Shuffles an array in place using the Fisher-Yates algorithm. */
function shuffle(array) {
    let currentIndex = array.length, randomIndex;
    while (currentIndex !== 0) {
        randomIndex = Math.floor(Math.random() * currentIndex);
        currentIndex--;
        [array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
    }
    return array;
}

/** Resets the deck by combining the discard pile, shuffling, and putting it back. */
function resetAndShuffleDeck() {
    GameState.deck = GameState.deck.concat(GameState.discard_pile);
    GameState.discard_pile = [];
    shuffle(GameState.deck);
    updateDeckDisplay();
}

/** Draws a specified number of cards from the deck to the hand. */
function drawCards(numCards) {
    let drawnCount = 0;
    while (drawnCount < numCards && GameState.hand.length < GameState.max_hand_size) {
        if (GameState.deck.length === 0) {
            if (GameState.discard_pile.length > 0) {
                resetAndShuffleDeck();
            } else {
                console.warn("Cannot draw card: Deck and discard pile are empty.");
                break;
            }
        }
        
        const card = GameState.deck.pop();
        // Reset selection state when drawing
        card.is_selected = false; 
        GameState.hand.push(card);
        drawnCount++;
    }
    renderHand();
}


// =================================================================
// 3. S.P. SCORING AND PLAY MECHANICS
// =================================================================

/** Calculates the Soul Power (S.P.) score of a played hand. */
function getHandScore(hand_cards) {
    let final_sp = hand_cards.reduce((sum, card) => sum + card.sp_value, 0);
    let final_multiplier = 1.0;

    // Apply Demon/Angel Multipliers
    for (const card of hand_cards) {
        if (card.type === 'Demon') {
            const demon = ASPECT_LOGIC[card.name];
            if (demon && demon.getMultiplier) {
                final_multiplier = demon.getMultiplier(hand_cards, final_multiplier);
            }
        }
    }
    
    // Final Score
    const final_score = final_sp * final_multiplier;
    return Math.round(final_score);
}

/** Executes the play action: scores, applies karma/penalties, and draws replacements. */
function playHand() {
    const selectedCards = GameState.hand.filter(card => card.is_selected);
    
    if (selectedCards.length === 0) {
        alert("Please select cards to Play (make a Soul Contract).");
        return;
    }
    if (GameState.hands_left <= 0) {
        alert("No hands left this Act!");
        return;
    }

    const score = getHandScore(selectedCards);
    let totalKarmaImpact = 0;

    // 1. Apply Karma Changes and Penalties/Utilities
    for (const card of selectedCards) {
        // Karma Change
        totalKarmaImpact += card.karma_impact;
        
        // Execute Deal Logic
        if (card.type === 'Demon' || card.type === 'Angel') {
            const aspect = ASPECT_LOGIC[card.name];
            if (aspect && aspect.penalty) { aspect.penalty(); }
            if (aspect && aspect.utility) { aspect.utility(selectedCards); }
        }
    }
    
    // 2. Update Game State
    GameState.current_sp += score;
    GameState.karma_score += totalKarmaImpact;
    GameState.hands_left -= 1;
    
    // 3. Move played cards to discard pile and draw
    GameState.hand = GameState.hand.filter(card => !card.is_selected);
    GameState.discard_pile = GameState.discard_pile.concat(selectedCards);
    drawCards(GameState.max_hand_size - GameState.hand.length); 

    // 4. Update UI
    updateStatusDisplay();
    console.log(`Karma Score: ${GameState.karma_score}`);
    
    // Check Win Condition
    if (GameState.current_sp >= GameState.sp_goal) {
        alert("CONTRACT FULFILLED! The Entity is satisfied... for now. Next Act starts.");
    }
}

/** Executes the discard action. */
function discardCards() {
    if (GameState.discards_left <= 0) {
        alert("No discards left this Act!");
        return;
    }
    
    const cardsToDiscard = GameState.hand.filter(card => card.is_selected);
    if (cardsToDiscard.length === 0) {
        alert("Select cards to discard them.");
        return;
    }

    // 1. Update State
    GameState.discards_left -= 1;
    
    // 2. Move discarded cards to discard pile and draw
    GameState.hand = GameState.hand.filter(card => !card.is_selected);
    GameState.discard_pile = GameState.discard_pile.concat(cardsToDiscard);
    drawCards(cardsToDiscard.length);

    // 3. Update UI
    updateStatusDisplay();
    alert(`Discarded ${cardsToDiscard.length} cards.`);
}


// =================================================================
// 4. UI RENDERING AND INITIALIZATION
// =================================================================

const HAND_AREA = document.getElementById('hand-area');
const CURRENT_SP_DISPLAY = document.getElementById('current-sp');
const SP_GOAL_DISPLAY = document.getElementById('sp-goal');
const KARMA_DISPLAY = document.getElementById('karma-score');
const DECK_COUNT_DISPLAY = document.getElementById('deck-count');
const DISCARD_COUNT_DISPLAY = document.getElementById('discard-count');
const ASPECT_LIST = document.getElementById('active-aspects-list');


function updateStatusDisplay() {
    CURRENT_SP_DISPLAY.innerText = GameState.current_sp.toLocaleString();
    SP_GOAL_DISPLAY.innerText = GameState.sp_goal.toLocaleString();
    document.getElementById('hands-left').innerText = GameState.hands_left;
    document.getElementById('discards-left').innerText = GameState.discards_left;
    KARMA_DISPLAY.innerText = GameState.karma_score;

    // Thematic Karma color change
    if (GameState.karma_score > 0) {
        KARMA_DISPLAY.style.color = 'var(--color-virtue)';
    } else if (GameState.karma_score < 0) {
        KARMA_DISPLAY.style.color = 'var(--color-sin)';
    } else {
        KARMA_DISPLAY.style.color = 'var(--color-accent)';
    }
    
    updateDeckDisplay();
}

/** Creates the HTML element for a single card. */
function createCardElement(card, index) {
    const element = document.createElement('div');
    element.className = `card ${card.type}`;
    element.innerHTML = `
        <strong>${card.name}</strong>
        <p>+${card.sp_value} S.P.</p>
        <small>Karma: ${card.karma_impact >= 0 ? '+' : ''}${card.karma_impact}</small>
    `;
    element.dataset.index = index;
    
    element.onclick = () => {
        card.is_selected = !card.is_selected;
        element.classList.toggle('selected', card.is_selected);
    };
    
    if (card.is_selected) {
        element.classList.add('selected');
    }

    return element;
}

/** Clears and re-renders the player's hand. */
function renderHand() {
    HAND_AREA.innerHTML = '';
    GameState.hand.forEach((card, index) => {
        HAND_AREA.appendChild(createCardElement(card, index));
    });
}

/** Updates the Deck and Discard counters. */
function updateDeckDisplay() {
    DECK_COUNT_DISPLAY.innerText = GameState.deck.length;
    DISCARD_COUNT_DISPLAY.innerText = GameState.discard_pile.length;
}

function initializeGame() {
    console.log("Initializing The Ledger of Souls...");
    
    // Initial Setup
    resetAndShuffleDeck();
    drawCards(GameState.max_hand_size); 

    // Initial UI Update
    updateStatusDisplay();
    
    // Placeholder for Permanent Effects (e.g., Passive Jokers)
    ASPECT_LIST.innerHTML = `<div style="color:#aaa;">No permanent effects active.</div>`;
}

// Attach functions to the global scope so the HTML can access them
window.playHand = playHand;
window.discardCards = discardCards;
window.onload = initializeGame;

// Run the initialization when the window loads
window.onload = initializeGame;
