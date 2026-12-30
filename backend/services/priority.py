import re

VALID_PRIORITIES = {'Critical', 'High', 'Moderate', 'Medium', 'Low'}

CRITICAL_KEYWORDS = [
    r'\bspark\w*', r'\bexposed wire\w*', r'\belectric shock\b', r'\bshort circuit\b',
    r'\bfire\b', r'\bsmoke\b', r'\bdanger\b', r'\bgas leak\b', r'\bcollapse\b',
    r'\blive wire\b', r'\bimmediate hazard\b'
]

HIGH_KEYWORDS = [
    r'\bflood\w*', r'\bburst pipe\b', r'\bheavy leak\w*', r'\bmajor leak\w*',
    r'\bsewage\b', r'\bceiling crack\b', r'\bstructural\b', r'\bpower outage\b',
    r'\bwater gushing\b', r'\bbroken glass door\b'
]

MEDIUM_KEYWORDS = [
    r'\bbroken bench\b', r'\bbroken chair\b', r'\bbroken desk\b', r'\bprojector\b',
    r'\bfan not working\b', r'\btube light\b', r'\bdoor latch\b', r'\bwindow lock\b',
    r'\bwhiteboard\b', r'\bpodium\b'
]

def recommend_priority(title: str, description: str, category: str = None) -> dict:
    """
    Evaluates title and description for safety risks and returns an explainable priority recommendation.
    """
    combined_text = f"{title or ''} {description or ''}".lower()

    # Check for Critical keywords
    for pattern in CRITICAL_KEYWORDS:
        if re.search(pattern, combined_text):
            return {
                'priority': 'Critical',
                'reason': f"Safety-critical keyword matched: '{re.search(pattern, combined_text).group()}'. Immediate danger or exposed electrical hazard detected.",
                'score': 100
            }

    # Check for High keywords
    for pattern in HIGH_KEYWORDS:
        if re.search(pattern, combined_text):
            return {
                'priority': 'High',
                'reason': f"Facility disruption keyword matched: '{re.search(pattern, combined_text).group()}'. Serious water, sewage, or structural impairment detected.",
                'score': 75
            }

    # Check for Medium keywords
    for pattern in MEDIUM_KEYWORDS:
        if re.search(pattern, combined_text):
            return {
                'priority': 'Medium',
                'reason': f"Classroom utility keyword matched: '{re.search(pattern, combined_text).group()}'. Damaged furniture or room fixture affecting academic use.",
                'score': 50
            }

    # Fallback based on category
    if category == 'Electrical':
        return {
            'priority': 'High',
            'reason': "Electrical issues are elevated to High priority by default for precautionary safety audit.",
            'score': 65
        }
    elif category in ('Plumbing', 'Infrastructure'):
        return {
            'priority': 'Medium',
            'reason': f"Standard operational {category} maintenance ticket.",
            'score': 45
        }

    return {
        'priority': 'Low',
        'reason': "Routine cosmetic upkeep, waste clearance, or non-hazardous campus maintenance.",
        'score': 25
    }

def validate_priority(priority: str) -> bool:
    return priority in VALID_PRIORITIES

