import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:loopo/screens/sell/sell_flow_controller.dart';

void main() {
  testWidgets('publishing on the review step reaches the success page', (
    tester,
  ) async {
    final controller = SellFlowController();
    await tester.pumpWidget(
      MaterialApp(
        home: PageView(
          controller: controller.pageController,
          // Eight form steps followed by the success screen.
          children: List.generate(
            SellFlowController.totalSteps + 1,
            (i) => Text('page $i'),
          ),
        ),
      ),
    );

    for (var i = 0; i < SellFlowController.totalSteps; i++) {
      controller.goToNext();
      await tester.pumpAndSettle();
    }

    expect(controller.currentStep, 8);
    expect(find.text('page 8'), findsOneWidget);

    // There is nothing after the success page.
    controller.goToNext();
    await tester.pumpAndSettle();
    expect(controller.currentStep, 8);
  });
}
